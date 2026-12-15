// One shared budget per upstream provider. Keep only its next permitted time on disk.
export function lookup(slot, upstream = (url, options) => fetch(url, options), clock = Date.now) {
  const cache = new Map()
  let busy = false
  return async (text) => {
    const now = clock()
    for (const [key, row] of cache) if (row.expiry <= now) cache.delete(key)
    const q = text.trim().replace(/\s+/g, ' ').toLowerCase()
    if (!q || q.length > 180) return { status: 400 }
    if (cache.has(q)) return { status: 200, rows: cache.get(q).rows }
    const next = slot.read()
    if (busy || next > now) return { status: 429, retry: Math.max(2, Math.ceil((next - now) / 1000)) }
    // Synchronous reservation before the first await, including across restarts.
    slot.write(now + 1500)
    busy = true
    try {
      const params = new URLSearchParams({
        format: 'jsonv2',
        q,
        countrycodes: 'us',
        bounded: '1',
        viewbox: '-123.57,38.9,-121.10,36.8',
        limit: '8',
      })
      const response = await upstream('https://nominatim.openstreetmap.org/search?' + params, {
        headers: {
          'User-Agent':
            'BayAreaAtlas/1.0 (+https://sfbay.fanj.net/; https://github.com/itdr8/SF-Bay-Env-Monitor)',
          'Accept-Language': 'en',
          Accept: 'application/json',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(8500),
        cache: 'no-store',
      })
      if (response.status === 429 || response.status === 403) {
        const retry = Math.max(60, Number(response.headers.get('Retry-After')) || 0)
        slot.write(clock() + retry * 1000)
        return { status: 429, retry }
      }
      if (!response.ok) return { status: 503 }
      const hits = await response.json()
      const rows = hits
        .slice(0, 8)
        .filter(
          (r) => typeof r.display_name === 'string' && Number.isFinite(+r.lat) && Number.isFinite(+r.lon),
        )
        .map((r) => ({
          lat: +r.lat,
          lon: +r.lon,
          display_name: r.display_name.split(', ').slice(0, 3).join(', ').slice(0, 150),
        }))
      if (cache.size >= 256) cache.delete(cache.keys().next().value)
      cache.set(q, { rows, expiry: clock() + 600000 })
      return { status: 200, rows }
    } catch {
      return { status: 503 }
    } finally {
      busy = false
    }
  }
}
