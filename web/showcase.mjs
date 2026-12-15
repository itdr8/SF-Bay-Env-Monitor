import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const url = process.env.ATLAS_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const out = '../assets'
await mkdir(out, { recursive: true })
try {
  const p = await browser.newPage({
    viewport: { width: 1536, height: 1024 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(20000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const press = (name) => p.getByRole('button', { name, exact: true }).first().click()
  const settle = async () => {
    await p.evaluate(() => document.fonts.ready)
    await p.waitForLoadState('networkidle')
    await p.waitForTimeout(2200)
    assert.equal(await p.locator('.warning,.map-error').count(), 0)
    assert.equal(errors.length, 0)
  }
  async function capture(name) {
    await settle()
    await p.mouse.move(18, 72)
    await p.evaluate(() => document.activeElement.blur())
    const bytes = await p.screenshot()
    const info = await sharp(bytes)
      .png({ compressionLevel: 9, palette: true, quality: 96, effort: 7 })
      .toFile(out + '/' + name + '.png')
    console.log(name, info.width, info.height, info.size)
  }
  await p.goto(url)
  await p.locator('.chart').waitFor()
  await capture('hero-atlas')
  await p.getByLabel('Search the Bay Area').click()
  await press('Embarcadero')
  await press('Simulator')
  for (const [name, n] of [
    ['Wildfire resilience', 6],
    ['Water & site remediation', 5],
    ['Clean mobility & ports', 8],
  ]) {
    const input = p.getByLabel(name)
    for (let i = 0; i < n; i++) await input.press('PageUp')
    assert.equal(await input.inputValue(), String(n * 10))
  }
  await p.locator('.sim-stats button').first().click()
  await p.evaluate(() => document.querySelectorAll('aside').forEach((x) => (x.scrollTop = 0)))
  console.log(
    'Panels',
    await p.locator('aside').evaluateAll((els) => els.map((el) => [el.clientHeight, el.scrollHeight])),
  )
  await capture('eco-passport')
  await press('Stories')
  await p.locator('.story>button').nth(3).click()
  await press('Dark atlas')
  await capture('bay-waters')
  await p.setViewportSize({ width: 1536, height: 1140 })
  await p.goto('about:blank')
  await p.goto(url + '/#site=60003267')
  await p.getByTestId('site-record').waitFor()
  await p.locator('.selected-site').waitFor()
  await capture('site-files')
  await p.goto('about:blank')
  await p.setViewportSize({ width: 1200, height: 630 })
  await p.goto(url)
  await p.locator('.chart').waitFor()
  // Create a social card using the actual live map and the atlas masthead.
  await p.addStyleTag({
    content: `
 .app{--header:0px}header,.drawer,.map-tools,.layer-wrap,.timeline,.hint,.legend,.finder{display:none}
 .social{position:absolute;top:0;bottom:0;left:0;width:535px;background:var(--paper);padding:56px;overflow:hidden;box-shadow:6px 0 30px #18312c11}
 .social img{width:76px}
 .social span{display:block;margin-top:34px;font:15px Plex;letter-spacing:.15em;color:#196052}
 .social h1{font:540 94px/.95 Newsreader;letter-spacing:-5px;margin:27px 0 0}
 .social em{color:var(--teal);font-weight:440}
 .social p{font-size:23px;margin-top:14px}
 .social svg.bridge{width:82%;bottom:-3px;mask-image:none}
 .attribution{bottom:7px;font-size:11px}
 `,
  })
  await p.evaluate(() => {
    const box = document.createElement('div')
    box.className = 'social'
    box.innerHTML =
      '<img src="/mark.svg"><span>ENVIRONMENT · 2016–2031</span><h1>Bay Area<br><em>Atlas</em></h1><p>Air, land &amp; water in nine counties</p>'
    box.append(document.querySelector('.bridge').cloneNode(true))
    document.querySelector('.app').append(box)
    window.dispatchEvent(new Event('resize'))
  })
  await settle()
  const og = await sharp(await p.screenshot({ scale: 'css' }))
    .png({ palette: true, quality: 94, compressionLevel: 9 })
    .toFile('public/og-preview.png')
  console.log('social', og.width, og.height, og.size)
} finally {
  await browser.close()
}
