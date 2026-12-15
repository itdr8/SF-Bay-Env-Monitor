import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
const root = process.env.ATLAS_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
const dir = '../output/playwright'
await mkdir(dir, { recursive: true })
const failures = [],
  notices = [],
  traffic = new Map(),
  passes = []
const pass = (message) => {
  passes.push(message)
  console.log('PASS', message)
}
async function start(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    permissions: ['clipboard-read', 'clipboard-write'],
    reducedMotion: 'reduce',
  })
  const p = await context.newPage()
  p.setDefaultTimeout(11000)
  p.on('request', (req) => {
    if (new URL(req.url()).hostname === 'nominatim.openstreetmap.org')
      failures.push('Browser contacted geocoder directly')
  })
  p.on('pageerror', (e) => failures.push('uncaught ' + e.message))
  p.on('console', (msg) => {
    if (msg.type() === 'error') failures.push('console ' + msg.text().slice(0, 160))
    else if (msg.type() === 'warning') notices.push(msg.text().slice(0, 140))
  })
  p.on('response', (r) => {
    const url = new URL(r.url())
    traffic.set(url.host, 1 + (traffic.get(url.host) || 0))
    if (r.status() >= 400)
      (r.url().startsWith(root) ? failures : notices).push(r.status() + ' ' + url.pathname)
  })
  p.on('requestfailed', (req) => {
    if (req.url().startsWith(root) && req.failure()?.errorText !== 'net::ERR_ABORTED')
      failures.push('failed ' + req.url())
  })
  await p.goto(root + '/', { waitUntil: 'domcontentloaded' })
  await p.locator('[data-testid=reading]').waitFor()
  await p.locator('.maplibregl-canvas').waitFor()
  await p.waitForTimeout(3000)
  return p
}
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const press = (p, name) => btn(p, name).first().click()
async function range(p, name, value) {
  const input = p.getByRole('slider', { name, exact: true })
  await input.focus()
  await input.press('Home')
  for (let i = 0; i < value; i++) await input.press('ArrowRight')
}
const snap = async (p, name) => {
  await p.waitForTimeout(900)
  await p.screenshot({ path: dir + '/' + name + '.png' })
}
let p
try {
  p = await start(1440, 900)
  assert(!(await p.locator('.map-error,.warning').count()))
  assert.equal(await p.getByTestId('reading').innerText(), '6.0')
  await snap(p, 'desktop')
  assert.match(await p.getByTestId('matched').innerText(), /15%/)
  assert.match(await p.locator('.basis').first().innerText(), /14 matched stations in 8 counties/)
  const metric = p.getByLabel('Map metric'),
    region = p.getByLabel('Region', { exact: true })
  await metric.selectOption('ozone')
  assert.equal(await p.getByTestId('reading').innerText(), '—')
  assert.match(await p.locator('.summary .note').first().innerText(), /1 of 9/)
  assert.equal(await p.getByTestId('matched').count(), 0)
  await region.selectOption('095')
  assert.match(await p.getByTestId('matched').innerText(), /6%/)
  await region.selectOption('bay')
  await metric.selectOption('no2')
  await range(p, 'Year', 8)
  assert.equal(await p.getByTestId('reading').innerText(), '—')
  assert(await p.locator('.partial-key').isVisible())
  await p.getByLabel('Year', { exact: true }).press('End')
  assert.match(await p.locator('.summary .note').first().innerText(), /last 2023/)
  await metric.selectOption('pm')
  await range(p, 'Year', 9)
  pass('desktop, matched changes, sparse years and scenario input coverage')
  await press(p, 'Land')
  assert(await p.getByText('1,764 census tracts').isVisible())
  await p.getByLabel('Map metric').selectOption('active')
  assert.equal(await p.getByTestId('reading').innerText(), '365')
  await snap(p, 'land')
  await press(p, 'Water')
  assert.equal(await p.getByTestId('reading').innerText(), '8.8')
  await snap(p, 'water')
  await press(p, 'Air')
  await range(p, 'Year', 0)
  assert.equal(await p.getByTestId('reading').innerText(), '7.3')
  await p.getByLabel('Year', { exact: true }).press('End')
  assert(await p.getByText('Scenario', { exact: true }).count())
  await press(p, 'Play timeline')
  await p.waitForTimeout(1650)
  await press(p, 'Pause timeline')
  assert.equal(await p.getByLabel('Year', { exact: true }).inputValue(), '2017')
  await press(p, 'Lockdown & fires')
  assert.equal(await p.getByTestId('reading').innerText(), '10.3')
  pass('land, water, air and 2016–2031 play/pause')
  for (let i = 0; i < 3; i++) {
    const tile = p.waitForResponse(
      (r) =>
        r.url().includes('gibs.earthdata.nasa.gov') &&
        r.url().includes(['TrueColor', 'Temp_Day', 'Aerosol'][i]) &&
        r.ok(),
      { timeout: 22000 },
    )
    if (i === 0) await press(p, 'NASA satellite')
    else await p.getByLabel('Satellite layer').selectOption(String(i))
    await tile
    if (i === 0) {
      await p.getByLabel('Satellite opacity').press('ArrowLeft')
      await snap(p, 'satellite')
    }
  }
  await press(p, 'Turn satellite off')
  pass('three live NASA GIBS tile sources')
  await p.getByLabel('Region', { exact: true }).selectOption('055')
  await press(p, '2025')
  assert.equal(await p.getByTestId('reading').innerText(), '—')
  await press(p, 'Fit Bay Area')
  await p.mouse.click(834, 503)
  await p.locator('.drawer .passport').waitFor()
  await press(p, 'Fit Bay Area')
  pass('missing Napa air value and pin drop')
  const search = p.getByLabel('Search the Bay Area')
  for (const q of ['Berkeley', '94105']) {
    await search.fill(q)
    await search.press('Enter')
    await p.locator('.passport h2').filter({ hasText: q }).waitFor()
    await press(p, 'Fit Bay Area')
  }
  await search.click()
  await press(p, 'Golden Gate Bridge')
  await p.locator('.drawer .passport').waitFor()
  assert.equal(p.url(), root + '/')
  await press(p, 'Share this spot')
  await press(p, 'Copy approximate')
  assert.equal(
    await p.evaluate(() => navigator.clipboard.readText()),
    'https://sfbay.fanj.net/#lat=37.82&lng=-122.48',
  )
  await btn(p, 'Share this spot').first().waitFor()
  await press(p, 'Share this spot')
  await press(p, 'Copy exact')
  const link = await p.evaluate(() => navigator.clipboard.readText())
  assert.equal(link, 'https://sfbay.fanj.net/#lat=37.8199&lng=-122.4783')
  await p.goto(root + '/?lat=37.7955&lng=-122.3935&q=Embarcadero')
  await p.locator('.passport h2').filter({ hasText: 'Embarcadero' }).waitFor()
  assert.equal(p.url(), root + '/')
  await p.goto('about:blank')
  await p.goto(root + '/' + new URL(link).hash)
  await p.locator('.passport h2').filter({ hasText: 'Golden Gate Bridge' }).waitFor()
  assert.equal(p.url(), root + '/')
  await snap(p, 'passport')
  pass('city, ZIP, landmark, clipboard and shared URL reload')
  await p.locator('nav').getByText('Compare').click()
  await p.getByLabel('Compare right').selectOption('p2')
  await p.getByLabel('Compare left').selectOption('041')
  await p.getByLabel('Compare right').selectOption('001')
  assert.equal(await p.locator('.versus').count(), 5)
  await press(p, 'Simulator')
  const before = await p.getByTestId('grade').first().innerText()
  for (const [name, k] of [
    ['Clean mobility & ports', 'no2'],
    ['Wildfire resilience', 'peak'],
    ['Water & site remediation', 'do'],
  ]) {
    const el = p.getByTestId('sim-' + k)
    const original = await el.innerText()
    await p.getByLabel(name).press('End')
    assert.notEqual(await el.innerText(), original)
  }
  assert.notEqual(await p.getByTestId('grade').first().innerText(), before)
  await snap(p, 'sim')
  await press(p, 'Reset')
  assert.equal(await p.getByTestId('grade').first().innerText(), before)
  pass('county and pin comparisons, all levers, grade and reset')
  await press(p, 'Stories')
  for (const el of await p.locator('.story>button').all()) await el.click()
  assert.equal(await p.locator('.story.selected').count(), 1)
  await press(p, 'Methodology and sources')
  assert.equal(await p.locator('.sources details').count(), 12)
  await press(p, 'Explore')
  await press(p, 'Dark atlas')
  await p.waitForTimeout(2500)
  await snap(p, 'dark')
  await press(p, 'Light atlas')
  pass('story cameras, sources and themes')
  await press(p, 'Fit Bay Area')
  const calls = []
  p.on('request', (req) => {
    if (req.url().startsWith(root + '/api/place')) calls.push(req)
  })
  await search.fill('1 Ferry Building, San Francisco, CA')
  await p.waitForTimeout(350)
  await search.press('Enter')
  await btn(p, 'Search online').waitFor()
  assert.equal(calls.length, 0)
  pass('typing and first submit stay local')
  if (!process.env.SKIP_NETWORK_SEARCH && !root.startsWith('http://127.0.0.1')) {
    const addressResponse = p.waitForResponse((r) => r.url() === root + '/api/place', { timeout: 14000 })
    await press(p, 'Search online')
    const response = await addressResponse
    assert.equal(response.status(), 200)
    assert.match(response.headers()['cache-control'], /no-store/)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].method(), 'POST')
    assert.equal(calls[0].postDataJSON().q, '1 Ferry Building, San Francisco, CA')
    assert.equal(p.url(), root + '/')
    await p
      .locator('.passport, .suggestions .result:not(.accent), .suggestions [role=alert]')
      .first()
      .waitFor({ timeout: 15000 })
    if (await p.locator('.suggestions .result:not(.accent)').count())
      await p.locator('.suggestions .result:not(.accent)').first().click()
    assert(await p.locator('.passport').isVisible(), 'Nominatim address lookup')
    pass('submitted Ferry Building address')
  }
  await p.close()
  p = await start(390, 844)
  await snap(p, 'mobile')
  assert(await p.evaluate(() => document.documentElement.scrollWidth === innerWidth))
  await press(p, 'Water')
  await press(p, 'Toggle details')
  assert(await p.locator('.chart').isVisible())
  await press(p, 'Air')
  await p.getByLabel('Search the Bay Area').click()
  await press(p, 'Port of Oakland')
  await snap(p, 'mobile-passport')
  await press(p, 'Simulator')
  await p.getByLabel('Wildfire resilience').press('End')
  await p.locator('.mobile-tab').click()
  await p.locator('.drawer .passport').waitFor()
  assert(
    await p.evaluate(
      () =>
        document.querySelector('.drawer').scrollWidth <= document.querySelector('.drawer').clientWidth + 1,
    ),
  )
  pass('mobile layers, passport and simulator')
} catch (e) {
  failures.push(String(e).slice(0, 500))
  if (p && !p.isClosed()) await snap(p, 'failure').catch(() => {})
} finally {
  await browser.close()
  await writeFile(
    dir + '/qa.json',
    JSON.stringify(
      { root, passes, failures, notices: [...new Set(notices)], traffic: Object.fromEntries(traffic) },
      null,
      2,
    ),
  )
  console.log('Failures', failures.length, failures.slice(0, 4), 'notices', notices.slice(0, 3))
  if (failures.length) process.exitCode = 1
}
