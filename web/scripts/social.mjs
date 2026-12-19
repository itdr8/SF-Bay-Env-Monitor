// Capture only our locally rendered plates and fonts. No map provider calls.
import { chromium } from 'playwright'
import { mkdirSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const root = 'http://127.0.0.1:4173'
const routes = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((m) => new URL(m[1]).pathname)
  .filter((path) => path !== '/')
mkdirSync('public/social', { recursive: true })
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await p.route('**/*', (route) =>
    route
      .request()
      .url()
      .startsWith(root + '/')
      ? route.continue()
      : route.abort(),
  )
  for (const path of routes) {
    const res = await p.goto(root + path)
    assert.equal(res.status(), 200)
    const file = 'public/social/' + path.slice(1, -1).replaceAll('/', '-') + '.png'
    await p.addStyleTag({
      content: [
        'header,footer,.skip,.crumb,.chapter,.stats,.buttons,.lede{display:none!important}',
        'body{height:630px;border-top:11px solid #175b51;overflow:hidden}',
        'main.wrap{width:1080px;margin:auto}',
        '.opening{grid-template-columns:510px 530px;gap:40px;height:619px;margin:0}',
        '.brand{font-size:36px;margin-bottom:56px}.brand img{width:43px;height:43px}',
        'h1{font-size:74px;overflow-wrap:normal}.kicker{font-size:16px}',
        '.tagline{font-size:21px;line-height:1.45;margin:25px 0 0}',
        '.plate figcaption{font-size:14px}',
      ].join('\n'),
    })
    const fits = await p.evaluate(async (path) => {
      const heading = document.querySelector('h1')
      const block = heading.parentElement
      const brand = document.querySelector('header .brand')
      block.prepend(brand)
      const tagline = document.createElement('p')
      tagline.className = 'tagline'
      tagline.textContent = path.startsWith('/sites/')
        ? document.querySelector('.lede').textContent.split('. ')[0]
        : path.startsWith('/counties/')
          ? 'Air quality, water and cleanup records'
          : path.startsWith('/methodology/')
            ? 'Observations, scenarios and data coverage'
            : 'A field guide to DTSC EnviroStor records'
      block.append(tagline)
      await document.fonts.ready
      for (let size = 74; size >= 46; size -= 2) {
        heading.style.fontSize = size + 'px'
        if (block.offsetHeight < 550 && heading.scrollWidth <= block.clientWidth + 1) return true
      }
      return false
    }, path)
    assert(fits, path)
    await p.screenshot({ path: file })
  }
  console.log('Verified and captured', routes.length, 'individual 1200 × 630 previews')
} finally {
  await browser.close()
}
