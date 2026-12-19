import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { readFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'

const root = process.env.ATLAS_URL || 'http://127.0.0.1:4173'
const home = 'https://sfbay.fanj.net'
const live = root.startsWith('https:')
const out = '../output/playwright/guides-' + (live ? 'live' : 'local')
mkdirSync(out, { recursive: true })
const expected = JSON.parse(readFileSync('public/data/data_manifest.json', 'utf8'))
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const failures = []
const pageErrors = (page) => {
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => failures.push(e.message.slice(0, 140)))
  page.on('console', (msg) => {
    if (msg.type() === 'error') failures.push(msg.text().slice(0, 130))
  })
  page.on('response', (response) => {
    if (response.url().startsWith(root + '/') && response.status() >= 400)
      failures.push([response.status(), new URL(response.url()).pathname])
  })
}
const snap = (page, label) => page.screenshot({ path: out + '/' + label + '.png', animations: 'disabled' })
const sizes = [320, 390, 768, 1024, 1440]
const highlights = new Map([
  ['/counties/', 'all'],
  ['/counties/santa-clara/', 'santa-clara'],
  ['/counties/napa/', 'napa'],
  ['/sites/60003267-saving-cleaners/', 'saving-cleaners'],
  ['/sites/07280002-zeneca-richmond/', 'richmond'],
  ['/cleanup-sites/', 'cleanup'],
  ['/methodology/', 'methods'],
])
const hash = (b) => createHash('sha256').update(b).digest('hex')
try {
  const ctx = await browser.newContext({ javaScriptEnabled: false, reducedMotion: 'reduce' })
  const p = await ctx.newPage()
  pageErrors(p)
  const map = await ctx.request.get(root + '/sitemap.xml')
  assert.equal(map.status(), 200)
  assert.match(map.headers()['content-type'], /xml/)
  assert.equal((await map.text()).trim(), readFileSync('dist/sitemap.xml', 'utf8').trim())
  const paths = [...(await map.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname)
  assert.equal(new Set(paths).size, 13 + Object.keys(expected.casePages).length)
  const fallback = await ctx.request.get(root + '/reports/example-missing/')
  assert.equal(fallback.status(), 404)
  assert.match(await fallback.text(), /noindex/)
  const titles = new Set(),
    descriptions = new Set(),
    links = [],
    anchors = new Set(),
    assets = new Set()
  for (const path of paths) {
    const r = await p.goto(root + path, { waitUntil: 'load' })
    assert.equal(r.status(), 200, path)
    assert.equal(p.url(), root + path, path)
    assert.doesNotMatch(r.headers()['x-robots-tag'] || '', /noindex/i)
    // Keep the same no-injection policy as the atlas even when the edge samples traffic.
    assert.match(r.headers()['cache-control'] || '', /\bno-transform\b/i, path)
    const info = await p.evaluate(() => ({
      h1: [...document.querySelectorAll('h1')].map((h) => h.innerText),
      title: document.title,
      desc: document.querySelector('meta[name=description]')?.content,
      canon: [...document.querySelectorAll('link[rel=canonical]')].map((n) => n.href),
      og: document.querySelector('meta[property="og:url"]')?.content,
      image: document.querySelector('meta[property="og:image"]')?.content,
      card: document.querySelector('meta[name="twitter:card"]')?.content,
      json: document.querySelector('script[type="application/ld+json"]')?.textContent,
      text: document.body.innerText,
      ids: [...document.querySelectorAll('[id]')].map((n) => n.id),
      links: [...document.links].map((n) => n.href),
      resources: performance.getEntriesByType('resource').map((r) => r.name),
    }))
    assert.equal(info.h1.length, 1, path)
    assert.deepEqual(info.canon, [home + path])
    assert.equal(info.og, home + path)
    assert.equal(info.card, 'summary_large_image')
    const preview =
      path === '/' ? '/og-preview.png' : '/social/' + path.slice(1, -1).replaceAll('/', '-') + '.png'
    assert.equal(info.image, home + preview)
    assert.equal(await p.locator('meta[name="twitter:image"]').getAttribute('content'), info.image)
    assets.add(preview)
    assert(info.desc && !descriptions.has(info.desc), path)
    assert(info.title && !titles.has(info.title), path)
    titles.add(info.title)
    descriptions.add(info.desc)
    const graph = JSON.parse(info.json)['@graph']
    assert.equal(graph[0].url, home + path)
    if (path !== '/') {
      // Only the same-origin choice control is present, never an injected analytics client.
      assert.deepEqual(
        await p.locator('script[src]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('src'))),
        ['/atlas-privacy.js'],
        path,
      )
      assert.equal(graph[1]['@type'], 'BreadcrumbList')
      assert.equal(graph[1].itemListElement.at(-1).item, home + path)
      assert(info.text.length > 800, path + ' too little source text')
      assert(!info.resources.some((x) => !x.startsWith(root + '/')), path)
    }
    assert.doesNotMatch(info.text, /\bundefined\b|\bNaN\b|@{|Lorem ipsum|TODO|\[object Object\]/)
    info.ids.forEach((id) => anchors.add(path + '#' + id))
    for (const url of info.links) {
      const u = new URL(url)
      if (u.origin !== root) {
        assert.equal(u.protocol, 'https:')
        continue
      }
      if (u.pathname === '/' && u.hash) {
        assert.match(
          u.hash,
          /^#(?:site=\d{8}|sites(?:&county=\d{3})?(?:&status=active)?|county=\d{3}&layer=(?:air|water|land))$/,
        )
      } else if (u.pathname.endsWith('/')) links.push([path, u.pathname, u.hash])
      else assets.add(u.pathname)
    }
    for (const width of sizes) {
      await p.setViewportSize({ width, height: width < 768 ? 844 : 930 })
      const overflow = await p.evaluate(async () => {
        await document.fonts.ready
        return document.documentElement.scrollWidth - innerWidth
      })
      assert(overflow <= 0, path + ' overflows by ' + overflow + ' at ' + width)
      if ([390, 1440].includes(width) && highlights.has(path))
        await snap(p, highlights.get(path) + '-' + width)
    }
  }
  for (const [from, path, fragment] of links) {
    assert(paths.includes(path), from + ' links to unknown ' + path)
    if (fragment) assert(anchors.has(path + fragment), from + ' missing ' + path + fragment)
  }
  for (const path of [...assets, '/robots.txt']) {
    const response = await ctx.request.get(root + path)
    assert.equal(response.status(), 200, path)
    if (path.endsWith('.png')) {
      const image = await response.body()
      assert.equal(image.readUInt32BE(16), 1200)
      assert.equal(image.readUInt32BE(20), 630)
    }
    if (live && path.endsWith('.json'))
      assert.equal(hash(await response.body()), hash(readFileSync('dist' + path)), path)
  }
  console.log(
    'PASS',
    paths.length,
    'canonical HTML pages without JS at',
    sizes.length,
    'widths,',
    links.length,
    'internal links,',
    assets.size,
    'data resources and real 404',
  )
  await ctx.close()

  const app = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  await app.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }))
  const a = await app.newPage()
  pageErrors(a)
  const cells = []
  a.on('request', (req) => {
    const u = new URL(req.url())
    if (u.pathname.startsWith('/cari/')) {
      cells.push(u.pathname)
      if (
        u.origin !== root ||
        u.search ||
        req.headers().referer ||
        !/^\/cari\/\d+-\d+\.json$/.test(u.pathname)
      )
        failures.push('Unexpected location details in water request')
    }
    if (u.hostname.endsWith('arcgis.com') || u.hostname.endsWith('ecoatlas.org'))
      failures.push('Third party lookup in map')
  })
  await a.goto(root + '/counties/santa-clara/')
  await a.getByText('Explore county map', { exact: true }).click()
  await a.getByLabel('Region', { exact: true }).waitFor({ state: 'attached' })
  assert.equal(await a.getByLabel('Region', { exact: true }).inputValue(), '085')
  assert.equal(await a.getByTestId('reading').innerText(), '7.6')
  await a.getByText('Read the Santa Clara County report').click()
  await a.getByText('Open water map', { exact: true }).click()
  await a.getByLabel('Map metric').waitFor({ state: 'attached' })
  assert.equal(await a.getByLabel('Map metric').inputValue(), 'do')
  assert.equal(await a.getByTestId('reading').innerText(), '8.2')
  assert.equal(cells.length, 0)
  await a.goto(root + '/counties/alameda/')
  await a.getByText('Browse Alameda files', { exact: true }).click()
  await a.getByLabel('Site county').waitFor({ state: 'attached' })
  assert.equal(await a.getByLabel('Site county').inputValue(), '001')
  assert.equal(
    await a.locator('.results-label b').innerText(),
    JSON.parse(readFileSync('public/data/hazard.json')).filter((s) => s.c === '001').length +
      740 +
      ' records',
  )
  await a.goto(root + '/counties/')
  await a.locator('.comparison a[href*="county=001"]').click()
  await a.getByLabel('Site county').waitFor({ state: 'attached' })
  assert.equal(await a.getByLabel('Site county').inputValue(), '001')
  assert.equal(await a.locator('.results-label b').innerText(), '124 records')
  console.log('PASS report to county, water layer and county site filter, no idle CARI request')

  await a.goto(root + '/sites/60003267-saving-cleaners/')
  await a.getByText('Open site on map', { exact: true }).click()
  const water = a.locator('.waterways').first()
  await water.getByText('Thompson Creek', { exact: true }).waitFor()
  assert.match(await water.innerText(), /225 m/)
  const activate = async () => {
    await water.getByRole('button', { name: 'Show water features' }).click()
    await a.getByRole('link', { name: 'SFEI CARI', exact: true }).waitFor()
    await a.waitForTimeout(950)
  }
  await activate()
  await snap(a, 'overlay')
  await water.getByRole('button', { name: 'Hide water features' }).click()
  await a.getByRole('link', { name: 'SFEI CARI', exact: true }).waitFor({ state: 'detached' })
  assert.equal(a.url(), root + '/')
  await a.getByText('Read case study & source document', { exact: true }).click()
  assert.equal(new URL(a.url()).pathname, '/sites/60003267-saving-cleaners/')
  await a.goto(root + '/#site=70000133')
  await water.getByText(/No mapped features/).waitFor()
  await a.goto(root + '/#site=07280002')
  await water.getByText('Baxter Creek', { exact: true }).waitFor()
  await activate()
  await snap(a, 'wetlands')
  await a.setViewportSize({ width: 390, height: 844 })
  await a.getByRole('button', { name: 'Dark atlas' }).click()
  await a.waitForTimeout(500)
  await snap(a, 'water-mobile')
  await a.goto(root + '/#lat=37.357213&lng=-121.863294')
  await a.locator('.passport .waterways').getByText('Thompson Creek', { exact: true }).waitFor()
  await activate()
  await snap(a, 'passport-water-mobile')
  assert.equal(a.url(), root + '/')
  assert(cells.length >= 4)
  console.log(
    'PASS case link round trip, CARI named, empty and wetland matches, dark map and mobile passport, coarse requests only',
  )
  if (!live) {
    await a.route(
      '**/cari/*.json',
      (route) => route.fulfill({ contentType: 'application/json', body: '{}' }),
      { times: 1 },
    )
    await a.goto(root + '/#site=60003267')
    await water.getByText(/inventory unavailable/).waitFor()
    await water.getByRole('button', { name: 'Try again' }).click()
    await water.getByText('Thompson Creek', { exact: true }).waitFor()
    console.log('PASS data failure stays distinct from no coverage and can retry')
  }
  await app.close()
  assert.deepEqual(failures, [])
  console.log('PASS no unhandled browser errors or failed local assets')
} finally {
  await browser.close()
  if (failures.length) console.log('Errors', failures.slice(0, 4))
}
