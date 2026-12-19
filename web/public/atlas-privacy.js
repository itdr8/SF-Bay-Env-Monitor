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

  const root = document.documentElement
  let storageBlocked = false
  function read() {
    try {
      const raw = localStorage.getItem(key)
      storageBlocked = false
      if (raw === null) return null
      const parts = /^(allow|decline)\.(\d{5})$/.exec(raw)
      if (parts && Number(parts[2]) > day() && Number(parts[2]) <= day() + 180) return parts[1]
      localStorage.removeItem(key)
    } catch {
      // Do not default on if we cannot read an earlier opt-out.
      storageBlocked = true
    }
    return null
  }

  let mode = 'pending'
  let choice = read()
  let temporary = false
  let script
  let started = false
  let failed = false
  const locked = () => restricted() || mode === 'blocked' || mode === 'unavailable' || mode === 'pending'
  const enabled = () => !locked() && (choice === 'allow' || (!choice && !storageBlocked && mode === 'on'))
  const publicPage = () => eligible && location.href === canonical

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
    if (!enabled() || !publicPage() || started || document.prerendering) return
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

  // This switch represents the preference across public pages. Private arrivals
  // are excluded even when a switch is on, including the privacy section's #link.
  function render() {
    const on = enabled()
    const pending = mode === 'pending' && !restricted()
    let status
    if (restricted() || mode === 'blocked') status = 'Off at your browser’s request.'
    else if (pending) status = 'Checking the regional default.'
    else if (mode === 'unavailable')
      status = 'Off because the privacy check was unavailable. Reload to retry.'
    else {
      if (temporary) status = 'Your choice applies to this page only.'
      else if (choice) status = 'Using your saved choice.'
      else if (storageBlocked) status = 'Off because saved choices are unavailable.'
      else status = on ? 'On by regional default.' : 'Off by regional default.'
      if (on && !publicPage()) status += ' This link is excluded.'
      else if (on && failed) status += ' The measurement script is unavailable.'
      else if (on && started && !script) status += ' Starts on the next public page.'
    }
    root.dataset.atlasPrivacy = pending ? 'pending' : 'ready'
    for (const button of document.querySelectorAll('[data-privacy-settings]')) {
      button.setAttribute('role', 'switch')
      button.setAttribute('aria-label', 'Web analytics')
      button.setAttribute('aria-checked', String(on))
      button.setAttribute('aria-disabled', String(locked()))
      button.title = locked()
        ? status
        : 'Turn ' + (on ? 'off' : 'on') + ' Cloudflare Web Analytics. ' + status
      button.setAttribute('aria-description', status)
      const label = button.querySelector('b')
      if (label) label.textContent = pending ? '…' : on ? 'On' : 'Off'
    }
    for (const note of document.querySelectorAll('[data-privacy-status]')) note.textContent = status
  }

  function sync() {
    if (!temporary) choice = read()
    if (!enabled() || !publicPage()) stop()
    else start()
    render()
  }

  document.addEventListener('click', (event) => {
    if (!event.target.closest?.('[data-privacy-settings]') || locked()) return
    choice = enabled() ? 'decline' : 'allow'
    if (choice === 'decline') stop()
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
    sync()
  })

  // The map header and sources panel mount after the static report controls.
  document.addEventListener('atlas-privacy-mount', render)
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
  document.addEventListener('prerenderingchange', sync, { once: true })

  async function policy() {
    if (restricted()) return 'blocked'
    try {
      const response = await fetch('/api/analytics-policy', {
        mode: 'same-origin',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        signal: AbortSignal.timeout(2500),
      })
      if (
        response.status === 200 &&
        response.headers.get('content-type')?.split(';')[0] === 'application/json'
      ) {
        const data = await response.json()
        if (['on', 'off', 'blocked'].includes(data?.mode)) return data.mode
      }
    } catch {
      // A timeout, blocked request or unreadable response must never enable measurements.
    }
    return 'unavailable'
  }

  render()
  policy().then((result) => {
    mode = result
    // Re-read storage in case another tab changed the setting during the check.
    sync()
  })
})()
