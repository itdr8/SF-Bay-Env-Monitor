// Optional browser measurements. Nothing from the map, query or hash goes in the configuration.
;(() => {
  'use strict'
  const origin = 'https://sfbay.fanj.net'
  if (window.top !== window.self || location.origin !== origin) return
  const canonical = document.querySelector('link[rel=canonical]')?.href
  if (!canonical || canonical !== origin + location.pathname) return

  // Cloudflare's public snippet ID identifies a property. It grants no API access.
  const publicSiteId = '21b9e387dd0c47cc8ebedad03f517667'
  const beaconUrl =
    'https://static.cloudflareinsights.com/beacon.min.js/vce701823e78c4301a35b7e07294d87301792088814092'
  const integrity = 'sha384-DSBfgE0somecFTMgit0M4sNXN8O0JQ/LGM3DGGPVvgXIPZvW+H1zSYjc6O83LLBv'
  const key = 'bay-atlas.analytics.v1'
  const day = () => Math.floor(Date.now() / 86400000)
  const restricted = () =>
    navigator.globalPrivacyControl === true ||
    navigator.doNotTrack === '1' ||
    window.doNotTrack === '1' ||
    navigator.msDoNotTrack === '1'

  // Keep the decision about the original entry even if the atlas later cleans the URL.
  // Only an origin-only public referrer is eligible, never an external path or query.
  const entry = performance.getEntriesByType('navigation')[0]?.name
  let eligible =
    location.href === canonical &&
    (!entry || entry === canonical) &&
    !document.documentElement.hasAttribute('data-private-entry') &&
    (!document.referrer || /^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}\/$/i.test(document.referrer))

  function read() {
    try {
      const raw = localStorage.getItem(key)
      if (raw === null) return null
      const parts = /^(allow|decline)\.(\d{5})$/.exec(raw)
      if (parts && Number(parts[2]) > day() && Number(parts[2]) <= day() + 180) return parts[1]
      localStorage.removeItem(key)
    } catch {
      // With storage blocked, an explicit choice applies to this document only.
    }
    return null
  }

  let choice = read()
  let temporary = false
  let script
  let started = false
  let failed = false
  const allowed = () => choice === 'allow' && !restricted() && eligible && location.href === canonical

  function stop() {
    if (!script) return
    // The integrity-pinned client reads this attribute on start and checks its global
    // before both the page-load and the final visibility beacon. Cover an in-flight fetch too.
    script.removeAttribute('data-cf-beacon')
    script.remove()
    script = undefined
    delete window.__cfBeacon
  }

  function start() {
    if (!allowed() || started || document.prerendering) return
    started = true
    script = document.createElement('script')
    script.async = true
    script.crossOrigin = 'anonymous'
    script.referrerPolicy = 'no-referrer'
    script.integrity = integrity
    script.dataset.cfBeacon = JSON.stringify({ token: publicSiteId, spa: false })
    script.onerror = () => {
      failed = true
      stop()
      render()
    }
    script.src = beaconUrl
    document.head.append(script)
  }

  const strip = document.createElement('aside')
  strip.id = 'atlas-choice'
  strip.setAttribute('aria-label', 'Optional analytics')
  strip.hidden = true
  strip.innerHTML = `
    <div>Allow Cloudflare to measure visits and page speed? <span>No tracking cookies. Searches and pins are excluded.</span>
      <button type="button" data-details>Details</button></div>
    <div class="choice-actions">
      <button type="button" data-choice="decline">Decline</button>
      <button type="button" data-choice="allow">Allow</button>
    </div>`
  const dialog = document.createElement('dialog')
  dialog.id = 'atlas-settings'
  dialog.setAttribute('aria-labelledby', 'atlas-settings-title')
  dialog.innerHTML = `
    <button type="button" class="choice-close" aria-label="Close privacy choices" autofocus>×</button>
    <h2 id="atlas-settings-title">Privacy choices</h2>
    <div class="choice-status" role="status"></div>
    <p>With your permission, Cloudflare Web Analytics measures visits and page speed. It receives the public page path, the referring site when available, and browser and performance details.</p>
    <p>We skip links with a query or a fragment. Analytics uses no cookies and receives no address searches, map pins or location history.</p>
    <p>The atlas works either way. We save your choice and its expiry day on this device for up to 180 days when storage is available. You can change it here anytime.</p>
    <a href="/methodology/#privacy">Map requests and hosting statistics ↗</a>
    <div class="choice-actions">
      <button type="button" data-choice="decline">Decline</button>
      <button type="button" data-choice="allow">Allow</button>
    </div>`
  document.body.prepend(strip)
  document.body.append(dialog)
  document.documentElement.dataset.atlasPrivacy = 'ready'

  function render() {
    const signal = restricted()
    strip.hidden = signal || choice !== null || !eligible || location.href !== canonical
    const status = dialog.querySelector('.choice-status')
    if (signal) status.textContent = 'Off · Your browser requests privacy.'
    else if (choice !== 'allow') status.textContent = 'Optional analytics are off.'
    else if (!eligible || location.href !== canonical) status.textContent = 'Allowed · Skipped for this link.'
    else if (failed) status.textContent = 'Allowed · The measurement script is unavailable.'
    else if (!script) status.textContent = 'Allowed · Starts on the next public page.'
    else status.textContent = 'Optional analytics are on.'
    if (temporary) status.textContent += ' This page only.'
    dialog.querySelector('[data-choice="allow"]').disabled = signal
    for (const button of dialog.querySelectorAll('[data-choice]')) {
      button.setAttribute('aria-pressed', String(button.dataset.choice === (signal ? 'decline' : choice)))
    }
  }

  function choose(value) {
    if (value === 'allow' && restricted()) return
    choice = value
    if (choice !== 'allow') stop()
    try {
      localStorage.setItem(key, choice + '.' + (day() + 180))
      temporary = false
    } catch {
      temporary = true
      try {
        localStorage.removeItem(key)
      } catch {
        /* Storage is disabled. */
      }
    }
    if (choice === 'allow') start()
    if (dialog.open) dialog.close()
    render()
  }

  for (const panel of [strip, dialog]) {
    for (const button of panel.querySelectorAll('[data-choice]')) {
      button.addEventListener('click', () => choose(button.dataset.choice))
    }
  }
  dialog.querySelector('.choice-close').addEventListener('click', () => dialog.close())
  // Esc dismisses this dialog without also closing the passport underneath it.
  dialog.addEventListener('keydown', (event) => event.stopPropagation())
  document.addEventListener('click', (event) => {
    if (event.target.closest?.('[data-privacy-settings], #atlas-choice [data-details]')) {
      render()
      dialog.showModal()
    }
  })
  function sync() {
    if (!temporary) choice = read()
    if (!allowed()) stop()
    render()
  }
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) sync()
  })
  window.addEventListener('pageshow', sync)
  document.addEventListener('visibilitychange', sync, true)
  window.addEventListener(
    'hashchange',
    (event) => {
      if (event.newURL !== canonical) eligible = false
      sync()
    },
    true,
  )
  document.addEventListener('prerenderingchange', start, { once: true })
  start()
  render()
})()
