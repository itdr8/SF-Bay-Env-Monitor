import { chromium, request } from 'playwright'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'

// Run against a local Pages build with production host checks intact. Use Cloudflare's
// unmodified, integrity-checked script but intercept all measurement posts before the network.
const home = 'https://sfbay.fanj.net'
const source = process.env.ATLAS_URL || 'http://127.0.0.1:4173'
assert(source === home || /^http:\/\/127\.0\.0\.1:\d+$/.test(source))
const out = '../output/playwright/privacy-' + (source === home ? 'live' : 'local')
await mkdir(out, { recursive: true })
const control = await readFile('dist/atlas-privacy.js', 'utf8')
const endpoint = 'https://cloudflareinsights.com/cdn-cgi/rum'
const clientURL = control.match(/const beaconUrl =\s*'([^']+)'/)[1]
const integrity = control.match(/const integrity =\s*'([^']+)'/)[1]
assert.match(clientURL, /^https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js\/v[0-9a-f]+$/)
const pref = 'bay-atlas.analytics.v1'
const report = '/counties/santa-clara/'
const key = 'atlas-privacy-probe'
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const failures = []
const total = { scripts: 0, posts: 0 }
// A page may still have static assets in flight when a private navigation replaces it.
const transport = await request.newContext()
const files = new Map()
const load = (path) => {
  if (!files.has(path)) files.set(path, transport.get(source + path, { timeout: 35000 }))
  return files.get(path)
}
const snapshot = (p, label) => p.screenshot({ path: out + '/' + label + '.png', animations: 'disabled' })
const bar = '#atlas-choice'
const settings = '#atlas-settings'
const accept = (p) => p.locator(bar + ' [data-choice=allow]').click()
const decline = (p) => p.locator(bar + ' [data-choice=decline]').click()
const set = (p, value) => p.locator(settings + ' [data-choice=' + value + ']').click()
const read = (p) => p.evaluate((k) => localStorage.getItem(k), pref)
const open = (p) => p.locator('[data-privacy-settings]').first().click()
const triggerHidden = (p) =>
  p.evaluate(() => {
    // Exercise the page-end beacon even in headless browsers without background tabs.
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    delete document.visibilityState
  })

async function testContext(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const log = { scripts: 0, posts: [], requests: 0, lookups: 0 }
  if (options.gpc || options.dnt || options.noStorage) {
    await ctx.addInitScript(({ gpc, dnt, noStorage }) => {
      if (gpc) Object.defineProperty(navigator, 'globalPrivacyControl', { value: true })
      if (dnt) Object.defineProperty(navigator, 'doNotTrack', { value: '1' })
      if (noStorage)
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException()
          },
        })
    }, options)
  }
  const firstParty = options.preview || home
  ctx.on('page', (page) => {
    page.setDefaultTimeout(15000)
    page.on('pageerror', (error) => failures.push('Unhandled script exception ' + error.name))
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !options.failClient && !/WebGL|tile/i.test(msg.text())) {
        failures.push(
          'Browser error ' +
            msg
              .text()
              .replace(/[0-9a-f]{24,}/gi, '[id]')
              .split('?')[0]
              .slice(0, 155),
        )
      }
    })
  })
  await ctx.route('**/*', async (route) => {
    const req = route.request()
    const u = new URL(req.url())
    if (u.hostname.endsWith('cloudflareinsights.com') || u.pathname.startsWith('/cdn-cgi/rum')) {
      log.requests++
      const headers = await req.allHeaders()
      if (headers.cookie || headers.referer || headers.authorization)
        failures.push('Unexpected analytics header')
      if (u.href === clientURL && req.method() === 'GET') {
        total.scripts++
        log.scripts++
        if (options.delay) await options.delay
        if (options.failClient) return route.abort('blockedbyclient')
        return route.fulfill({
          status: 200,
          contentType: 'text/javascript',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: client,
        })
      }
      if (u.href !== endpoint || !['POST', 'OPTIONS'].includes(req.method())) {
        failures.push('Unexpected analytics destination')
        return route.abort()
      }
      if (req.method() === 'POST') {
        const raw = req.postData() || ''
        let data = {}
        try {
          data = JSON.parse(raw)
        } catch {
          failures.push('Unreadable analytics body')
        }
        // Inspect the actual bytes, including any load, attribution and web-vitals fields.
        if (
          /"(?:lat|lng|lon|latitude|longitude|coordinates|address|search|query)"\s*:|37\.357213|121\.863294/i.test(
            raw,
          )
        ) {
          failures.push('Unexpected location or query fields')
        }
        // A numeric timestamp can contain the test ZIP. Check text separately.
        const text = JSON.stringify(data, (_k, v) => (typeof v === 'number' ? null : v))
        if (
          /atlas-privacy-probe|37\.357213|121\.863294|37\.82|122\.48|\b94105\b|Golden Gate|Ferry Building|lat=|lng=|\/cari\/|\/api\/place|openfreemap\.org|nominatim|earthdata\.nasa\.gov/i.test(
            text,
          )
        ) {
          failures.push('Sensitive or map content in analytics')
        }
        if (!publicPages.has(data.location)) failures.push('Noncanonical analytics URL')
        if (data.referrer && data.referrer !== 'https://example.org/') failures.push('Unexpected referrer')
        if (!data.siteToken || !control.includes(data.siteToken)) failures.push('Wrong analytics property')
        if (headers.origin !== home) failures.push('Unexpected origin')
        total.posts++
        log.posts.push({ page: data.location, type: data.eventType })
      }
      return route.fulfill({
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': home,
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'content-type',
        },
      })
    }
    if (u.origin === firstParty) {
      // Never send a test query, synthetic address, or navigation referrer to the edge.
      if (u.pathname === '/api/place' && req.method() === 'POST' && req.postDataJSON().q === key) {
        log.lookups++
        return route.fulfill({ json: [] })
      }
      if (req.method() !== 'GET') {
        failures.push('Unexpected non-GET to the atlas')
        return route.abort()
      }
      const response = await load(u.pathname)
      if (!response.ok()) failures.push('Failed local file ' + u.pathname)
      if (u.pathname === '/atlas-privacy.js' && (await response.text()) !== control) {
        failures.push('Choice control differs from verified build')
      }
      return route.fulfill({ response })
    }
    if (
      ![
        'https://tiles.openfreemap.org',
        'https://s3.amazonaws.com',
        'https://gibs.earthdata.nasa.gov',
      ].includes(u.origin)
    ) {
      failures.push('Unexpected third-party host')
      return route.abort()
    }
    return route.continue()
  })
  const page = await ctx.newPage()
  const go = async (path, p = page, referer = undefined) => {
    await p.goto(firstParty + path, { waitUntil: 'domcontentloaded', referer, timeout: 35000 })
    if (!options.preview) await p.waitForSelector('html[data-atlas-privacy]', { state: 'attached' })
  }
  const until = async (check, message) => {
    for (let n = 0; n < 100; n++) {
      if (check()) return
      await page.waitForTimeout(75)
    }
    assert.fail(message)
  }
  return { ctx, log, page, go, until }
}

const publicPages = new Set(
  [...(await readFile('dist/sitemap.xml', 'utf8')).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
)
let client
try {
  const download = await browser.newContext()
  const response = await download.request.get(clientURL, { timeout: 35000 })
  assert(
    response.ok() && response.headers()['access-control-allow-origin'] === '*',
    'Official script unavailable',
  )
  client = await response.body()
  assert.equal('sha384-' + createHash('sha384').update(client).digest('base64'), integrity)
  await download.close()

  {
    const { ctx, log, page: p, go, until } = await testContext()
    await go('/')
    await p.locator('[data-testid=reading]').waitFor()
    assert(await p.locator(bar).isVisible())
    assert.equal(await read(p), null)
    assert.equal(log.requests, 0)
    await p.waitForTimeout(1100)
    await snapshot(p, 'desktop')
    for (const width of [320, 375, 390, 760, 861, 960, 980, 1152, 1280, 1440]) {
      await p.setViewportSize({ width, height: width === 320 ? 600 : 844 })
      const ok = await p.evaluate(() => {
        const [b, n, u, a, m] = ['.brand', 'nav', '.utilities', '#atlas-choice', 'main'].map((s) =>
          document.querySelector(s).getBoundingClientRect(),
        )
        const [no, yes] = [...document.querySelectorAll('#atlas-choice [data-choice]')].map((el) =>
          el.getBoundingClientRect(),
        )
        return (
          document.documentElement.scrollWidth <= innerWidth &&
          m.bottom <= innerHeight + 1 &&
          a.bottom <= b.top &&
          b.right <= u.left &&
          u.right <= innerWidth &&
          Math.abs(no.width - yes.width) < 1 &&
          no.height === yes.height &&
          (innerWidth < 760 || (b.right <= n.left && n.right <= u.left))
        )
      })
      assert(ok, 'Privacy UI at ' + width)
      if (width === 390) {
        await p.waitForTimeout(900)
        await snapshot(p, 'mobile')
      }
    }
    await decline(p)
    assert.match(await read(p), /^decline\.\d{5}$/)
    await go(report)
    assert(!(await p.locator(bar).isVisible()))
    assert.equal(log.requests, 0)
    await open(p)
    await set(p, 'allow')
    await until(() => log.posts.length > 0, 'No opt-in report')
    assert.equal(log.posts[0].page, home + report)
    assert.match(await read(p), /^allow\.\d{5}$/)
    await go('/')
    await p.locator('[data-testid=reading]').waitFor()
    await until(() => log.posts.some((e) => e.page === home + '/'), 'Home opt-in missing')
    const search = p.getByLabel('Search the Bay Area')
    await search.fill(key)
    await search.press('Enter')
    assert.equal(log.lookups, 0)
    await p.getByRole('button', { name: 'Search online' }).click()
    await until(() => log.lookups === 1, 'Explicit geocoder confirmation')
    await p.mouse.click(834, 503)
    await p.locator('.drawer .passport').waitFor()
    await p.getByRole('button', { name: 'Fit Bay Area' }).click()
    await search.fill('94105')
    await search.press('Enter')
    await p.locator('.passport h2').filter({ hasText: '94105' }).waitFor()
    await open(p)
    await snapshot(p, 'settings')
    await p.keyboard.press('Escape')
    assert(await p.locator('.passport').isVisible())
    await triggerHidden(p)
    await p.waitForTimeout(350)
    assert.equal(log.posts.filter((e) => e.page === home + '/' && e.type === 1).length, 1)
    assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), [pref])
    assert.equal((await ctx.cookies([home, endpoint, clientURL])).length, 0)
    const other = await ctx.newPage()
    await go('/cleanup-sites/', other)
    await until(() => log.posts.some((e) => e.page === home + '/cleanup-sites/'), 'Second tab missing')
    await open(p)
    await set(p, 'decline')
    for (const tab of [p, other]) {
      await tab.waitForFunction(() => !window.__cfBeacon && !document.querySelector('[data-cf-beacon]'))
    }
    const after = log.requests
    await triggerHidden(other)
    await go('/methodology/')
    await p.waitForTimeout(300)
    assert.equal(log.requests, after, 'Activity after withdrawal')
    await ctx.close()
    console.log(
      'PASS 10 layouts, zero requests until opt-in, no analytics cookies, payload, map search, two-tab withdrawal',
    )
  }
  {
    const { ctx, log, page: p, go, until } = await testContext()
    await go('/methodology/')
    await accept(p)
    await until(() => log.posts.length, 'Allow on first visit')
    await go('/counties/', p, 'https://example.org/')
    await until(() => log.posts.some((e) => e.page === home + '/counties/'), 'Public referral')
    await triggerHidden(p)
    await p.waitForTimeout(250)
    const before = log.requests
    for (const link of [
      '/?lat=37.357213&lng=-121.863294&q=' + key,
      '/#lat=37.357213&lng=-121.863294',
      '/#site=60003267',
      '/?q=' + key,
      '/counties/alameda/?q=' + key,
      '/sites/60003267-saving-cleaners/#' + key,
    ]) {
      // Start a new document for fragment-only arrivals too.
      await p.goto('about:blank')
      await go(link)
      if (link.startsWith('/#') || link.startsWith('/?')) {
        await p.locator('.maplibregl-canvas').waitFor()
        assert.equal(p.url(), home + '/')
      }
      assert(!(await p.locator(bar).isVisible()))
      assert.equal(await p.locator('[data-cf-beacon]').count(), 0)
    }
    await p.goto('about:blank')
    await go(report, p, 'https://example.org/private/' + key + '?q=' + key)
    if (await p.evaluate(() => document.referrer.includes('/private/'))) {
      assert.equal(await p.locator('[data-cf-beacon]').count(), 0)
    }
    await p.waitForTimeout(300)
    assert.equal(log.requests, before, 'Private arrival must not load analytics')
    await p.evaluate((k) => localStorage.setItem(k, 'allow.10000'), pref)
    await go('/counties/')
    assert(await p.locator(bar).isVisible())
    assert.equal(await read(p), null)
    assert.equal(log.requests, before)
    await ctx.close()
    console.log(
      'PASS clean referral, private paths, query and fragment links, legacy URL cleanup, expired choice',
    )
  }
  for (const signal of ['gpc', 'dnt']) {
    const { ctx, log, page: p, go } = await testContext({ [signal]: true })
    await go(report)
    await p.evaluate((k) => localStorage.setItem(k, 'allow.' + (Math.floor(Date.now() / 86400000) + 7)), pref)
    await go('/counties/')
    await open(p)
    assert(await p.locator(settings + ' [data-choice=allow]').isDisabled())
    assert(!(await p.locator(bar).isVisible()))
    assert.equal(log.requests, 0)
    await ctx.close()
  }
  {
    const { ctx, log, page: p, go } = await testContext({ noStorage: true })
    await go(report)
    await decline(p)
    await go('/counties/')
    assert(await p.locator(bar).isVisible())
    assert.equal(log.requests, 0)
    await ctx.close()
  }
  {
    const { ctx, log, page: p, go } = await testContext({ preview: 'https://sf-bay-env-monitor.pages.dev' })
    await go(report)
    assert.equal(await p.locator(bar).count(), 0)
    assert.equal(log.requests, 0)
    await ctx.close()
  }
  {
    let finish
    const delay = new Promise((resolve) => {
      finish = resolve
    })
    const { ctx, log, page: p, go, until } = await testContext({ delay })
    await go(report)
    await accept(p)
    await until(() => log.scripts, 'Script fetch pending')
    await open(p)
    await set(p, 'decline')
    finish()
    await p.waitForTimeout(550)
    await triggerHidden(p)
    await p.waitForTimeout(300)
    assert.equal(log.posts.length, 0, 'Delayed client must honor withdrawal')
    await ctx.close()
  }
  {
    const { ctx, log, page: p, go } = await testContext({ failClient: true })
    await go('/')
    await accept(p)
    await p.locator('[data-testid=reading]').waitFor()
    await open(p)
    await p.locator('.choice-status').filter({ hasText: 'unavailable' }).waitFor()
    await set(p, 'decline')
    assert.equal(log.posts.length, 0)
    await ctx.close()
  }
  assert.deepEqual(failures, [])
  console.log('PASS GPC, DNT, blocked storage, preview exclusion, slow and blocked analytics')
  console.log('Verified official script integrity. Intercepted', total.posts, 'reports, forwarded none.')
} finally {
  await browser.close()
  await transport.dispose()
}
