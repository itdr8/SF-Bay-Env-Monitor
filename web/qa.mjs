import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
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
  // Keep regression traffic out of production Web Analytics.
  await context.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }))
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
async function checkMapGroup(p) {
  // Locate a drawn teal group, independent of font loading and upstream basemap changes.
  const { data, info } = await sharp(await p.screenshot())
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const isGroup = (x, y) => {
    const i = (y * info.width + x) * 3
    return Math.abs(data[i] - 21) < 20 && Math.abs(data[i + 1] - 89) < 20 && Math.abs(data[i + 2] - 79) < 20
  }
  let hit = false
  for (let y = 210; y < info.height - 140 && !hit; y += 6) {
    for (let x = 515; x < info.width - 200; x += 6) {
      if (
        !isGroup(x, y) ||
        !isGroup(x - 4, y) ||
        !isGroup(x + 4, y) ||
        !isGroup(x, y + 4) ||
        !isGroup(x, y - 4)
      )
        continue
      await p.mouse.move(x, y)
      await p.waitForTimeout(75)
      const label = await p
        .locator('.map-tip b')
        .textContent({ timeout: 300 })
        .catch(() => '')
      if (!label?.includes('grouped records')) continue
      const canvas = p.locator('.maplibregl-canvas')
      const before = await canvas.screenshot()
      await p.mouse.click(x, y)
      await p.waitForTimeout(1000)
      assert(!before.equals(await canvas.screenshot()))
      assert.equal(await p.locator('.results-label b').innerText(), '3,151 records')
      assert.equal(await p.locator('.radius-box').count(), 0)
      hit = true
      break
    }
  }
  assert(hit, 'No clickable map group found')
}
async function verifyFiles(p) {
  const files = p.locator('.site-panel')
  const result = () => p.locator('.results-label b').innerText()
  const group = (name) => p.locator('.file-groups button').filter({ hasText: name }).click()
  const search = p.getByLabel('Find a site', { exact: true })
  const choose = (id) => p.locator('[data-site="' + id + '"]').click()
  const record = p.getByTestId('site-record')
  const back = () => p.locator('.file-back').click()
  const pce = 'Tetrachloroethylene (PCE)'
  await press(p, 'Browse site files')
  assert.equal(await result(), '3,151 records')
  assert.equal(await p.locator('.timeline').count(), 0)
  await p.waitForTimeout(1000)
  await checkMapGroup(p)
  await p.locator('nav').getByText('Site files', { exact: true }).click()
  pass('grouped records on MapLibre zoom in without dropping a pin')
  await group('Active')
  assert.equal(await result(), '365 records')
  await p.getByLabel('Past use').selectOption('DRY CLEANING')
  assert.equal(await result(), '95 records')
  await snap(p, 'dry-cleaners')
  await p.getByLabel('Past use').selectOption('')
  await p.getByLabel('Contaminant', { exact: true }).selectOption(pce)
  assert.equal(await result(), '176 records')
  await press(p, 'Potential')
  assert.equal(await result(), '169 records')
  await press(p, 'Either')
  assert.equal(await result(), '176 records')
  await p.getByLabel('Site county').selectOption('085')
  await press(p, 'More filters')
  await p.getByLabel('Potential media').selectOption('SV')
  await search.fill('Saving Cleaners')
  assert.equal(await result(), '1 record')
  await p.getByLabel('Land use restriction listed').check()
  assert.equal(await result(), '0 records')
  await p.getByLabel('Land use restriction listed').uncheck()
  await choose('60003267')
  await record.waitFor()
  assert.match(await record.innerText(), /Saving Cleaners/)
  assert.match(await record.innerText(), /Confirmed concerns · 7/)
  assert.match(await record.innerText(), /Soil vapor/)
  assert.match(await record.innerText(), /None listed/)
  assert.match(
    await record.getByText('DTSC record', { exact: true }).getAttribute('href'),
    /services3\.arcgis\.com.*60003267/,
  )
  assert.match(await record.locator('.record-source').getAttribute('href'), /global_id=60003267/)
  await press(p, pce)
  assert(await record.getByText(/perchloroethylene/).isVisible())
  await press(p, 'Copy site link')
  const url = await p.evaluate(() => navigator.clipboard.readText())
  assert.equal(url, 'https://sfbay.fanj.net/#site=60003267')
  await back()
  assert.equal(await result(), '1 record')
  await choose('60003267')
  await press(p, pce)
  await record.getByText(/Find confirmed listings/).click()
  assert.equal(await result(), '332 records')
  await press(p, 'Reset filters')
  await search.fill('CAT000613943')
  await choose('CAT000613943')
  assert.match(await record.innerText(), /waste facility permit record/)
  assert.doesNotMatch(await record.innerText(), /Confirmed concerns/)
  await back()
  await search.fill('07280002')
  await choose('07280002')
  assert.match(await record.locator('.record-source').getAttribute('href'), /global_id=07280002/)
  await back()
  await search.fill('01020001')
  await choose('01020001')
  await record.locator('.same-point summary').click()
  const id = await record.locator('.record-label').innerText()
  await record.locator('.same-point button').first().click()
  assert.notEqual(await record.locator('.record-label').innerText(), id)
  await back()
  await search.fill('07990015')
  await choose('07990015')
  assert(await record.getByText(/outside the atlas/).isVisible())
  assert.equal(await record.getByText('Eco Passport here').count(), 0)
  pass('site filters, confirmed vs potential, agency links, permits, co-location, boundary exceptions')
  await p.goto('about:blank')
  await p.goto(root + '/' + new URL(url).hash)
  await record.getByText('Saving Cleaners', { exact: true }).waitFor()
  await p.locator('.selected-site').waitFor()
  assert.equal(p.url(), root + '/')
  await snap(p, 'site-file')
  await press(p, 'Eco Passport here')
  await press(p, 'Browse nearby sites')
  for (const [radius, expected] of [
    ['5 km', 95],
    ['3 km', 32],
    ['1 km', 5],
    ['500 m', 2],
  ]) {
    await files.getByRole('button', { name: radius, exact: true }).click()
    assert.equal(await result(), expected + ' records')
    assert.equal(await p.locator('.file-list button').first().getAttribute('data-site'), '60003267')
  }
  await snap(p, 'nearby')
  const pin = await p.locator('.maplibregl-marker.pin').boundingBox()
  assert(pin)
  await p.mouse.click(pin.x + pin.width / 2, pin.y + pin.height - 1)
  await record.getByText('Saving Cleaners', { exact: true }).waitFor()
  assert.equal(p.url(), root + '/')
  await press(p, 'Copy site link')
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), url)
  await back()
  assert.equal(await result(), '2 records')
  await press(p, 'All counties')
  assert.equal(await result(), '3,151 records')
  await press(p, 'Close site files')
  await press(p, 'Fit Bay Area')
  pass('site link reload, Eco Passport, 4 ring distances, rendered map click and private sharing')
  const main = p.getByLabel('Search the Bay Area')
  const network = []
  p.on('request', (req) => {
    if (req.url().startsWith(root + '/api/place')) network.push(req)
  })
  await main.fill('Saving Cleaners')
  await p.locator('.suggest-files').getByText('Saving Cleaners', { exact: false }).first().click()
  await record.getByText('Saving Cleaners', { exact: true }).waitFor()
  await main.fill('07280002')
  await main.press('Enter')
  await record.getByText(/Zeneca Richmond/i).waitFor()
  assert.equal(network.length, 0)
  assert.equal(p.url(), root + '/')
  await press(p, 'Fit Bay Area')
  await p.goto(root + '/#sites')
  await p.locator('.file-search').waitFor()
  assert.equal(await result(), '3,151 records')
  assert.equal(p.url(), root + '/')
  await press(p, 'Fit Bay Area')
  pass('directory link and local site lookup by name and ID')
}
async function verifyMobileFiles(p) {
  await p.locator('nav').getByText('Site files', { exact: true }).click()
  await p.getByLabel('Find a site').waitFor()
  await press(p, 'Filters')
  await p.getByLabel('Past use').selectOption('DRY CLEANING')
  await p.locator('.file-groups button').filter({ hasText: 'Active' }).click()
  assert.equal(await p.locator('.results-label b').innerText(), '95 records')
  await p.getByLabel('Find a site').fill('60003267')
  await p.locator('[data-site="60003267"]').click()
  await snap(p, 'mobile-record')
  await press(p, 'Dark atlas')
  await press(p, 'Tetrachloroethylene (PCE)')
  assert(await p.locator('.chemical-note').isVisible())
  await snap(p, 'mobile-guide')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('.results-label b').innerText(), '1 record')
  await press(p, 'Close site files')
  await press(p, 'Light atlas')
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [760, 920],
    [980, 735],
    [1152, 768],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height })
    await p.locator('nav').getByText('Site files', { exact: true }).click()
    const ok = await p.evaluate(() => {
      const drawer = document.querySelector('.drawer')
      const boxes = ['.brand', 'nav', '.utilities'].map((s) =>
        document.querySelector(s).getBoundingClientRect(),
      )
      return (
        document.documentElement.scrollWidth <= innerWidth &&
        drawer.scrollWidth <= drawer.clientWidth + 1 &&
        boxes.every((b) => b.left >= -1 && b.right <= innerWidth + 1) &&
        (innerWidth < 760 || (boxes[0].right <= boxes[1].left + 1 && boxes[1].right <= boxes[2].left + 1))
      )
    })
    assert(ok, 'Navigation or site drawer overflow ' + width)
    await press(p, 'Close site files')
  }
  pass('mobile site filters, dark guide, keyboard back and six viewport widths')
}

async function verifyStaticHome() {
  const home = 'https://sfbay.fanj.net/'
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } })
  try {
    const response = await page.goto(root + '/')
    assert.equal(response.status(), 200)
    assert.doesNotMatch(response.headers()['x-robots-tag'] || '', /noindex/i)
    assert.equal(await page.locator('meta[name="robots"][content*="noindex"]').count(), 0)
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), home)
    assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'), home)
    assert.match(await page.title(), /San Francisco Bay Area Atlas/)
    assert.match(await page.locator('meta[name=description]').getAttribute('content'), /2016–2025/)
    const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())
    const [site, app] = schema['@graph']
    assert.equal(site['@type'], 'WebSite')
    assert.equal(site.url, home)
    assert.equal(site.name, await page.locator('h1').innerText())
    assert.equal(app['@type'], 'WebApplication')
    assert.equal(app.isPartOf['@id'], site['@id'])
    assert.equal(app.url, home)
    const guide = page.locator('#atlas-guide')
    assert(await guide.isVisible())
    assert.match(await guide.innerText(), /2026–2031/)
    assert.equal(await guide.locator('h3').count(), 4)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    pass('static mobile guide, canonical, social metadata and structured data without JavaScript')
  } finally {
    await page.close()
  }
}

let p
try {
  await verifyStaticHome()
  p = await start(1440, 900)
  assert(!(await p.locator('.map-error,.warning').count()))
  assert.equal(await p.getByTestId('reading').innerText(), '6.0')
  await snap(p, 'desktop')
  const about = p.locator('.guide-toggle summary')
  await about.click()
  assert(await p.locator('#atlas-guide').isVisible())
  for (const href of ['/counties/', '/cleanup-sites/', '/methodology/', '/data/data_manifest.json']) {
    assert.equal(await p.locator('#atlas-guide a[href="' + href + '"]').count(), 1)
  }
  await about.click()
  await p.locator('.drawer').evaluate((node) => node.scrollTo(0, 0))
  pass('same guide available in the interactive atlas')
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
  await verifyFiles(p)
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
  await p.locator('.brand').click()
  await verifyMobileFiles(p)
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
