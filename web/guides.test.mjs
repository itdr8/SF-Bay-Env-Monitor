import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cell, cellPath, decodePath, localWaters, waterYear } from './src/waters.ts'
import { siteId, groupFor } from './src/siteData.ts'
import { countyPath } from './src/data.ts'
import { onRequest } from './functions/api/analytics-policy.js'

const read = (path) => JSON.parse(readFileSync(new URL('./public' + path, import.meta.url), 'utf8'))
const load = (pos) => read(cellPath(pos))
const cases = read('/evidence/cases.json')
const manifest = read('/data/data_manifest.json')
const cleanup = read('/data/cleanup.json')
const sites = new Map(cleanup.map((s) => [siteId(s), s]))
const ids = Object.keys(read('/cari/index.json').cells)

test('Analytics defaults use Cloudflare country metadata only and never cache or echo it', async () => {
  const route = '/api/analytics-policy'
  const base = 'https://sfbay.fanj.net'
  assert(read('/_routes.json').include.includes(route))
  const policy = (country, headers, url = base + route, method = 'GET') => {
    const request = new Request(url, { method, headers })
    if (country !== undefined) request.cf = { country }
    return onRequest({ request })
  }
  for (const country of ['US', 'GB', 'DE', 'CH', 'CA', 'JP', 'XX', 'T1', 'us', '', null, undefined]) {
    const response = policy(country, { 'CF-IPCountry': country === 'US' ? 'CA' : 'US' })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { mode: country === 'US' ? 'on' : 'off' })
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.equal(response.headers.get('cdn-cache-control'), 'no-store')
    assert.equal(response.headers.get('cloudflare-cdn-cache-control'), 'no-store')
    assert.equal(response.headers.get('cross-origin-resource-policy'), 'same-origin')
    assert.equal(response.headers.get('access-control-allow-origin'), null)
    assert.equal(response.headers.get('set-cookie'), null)
    assert.match(response.headers.get('x-robots-tag'), /noindex/)
  }
  for (const signal of [{ 'Sec-GPC': '1' }, { DNT: '1' }]) {
    assert.deepEqual(await policy('US', signal).json(), { mode: 'blocked' })
  }
  for (const url of [base + route + '?country=US', 'https://sf-bay-env-monitor.pages.dev' + route]) {
    assert.deepEqual(await policy('US', {}, url).json(), { mode: 'blocked' })
  }
  assert.equal(policy('US', {}, base + route, 'POST').status, 405)
})

test('Directory records, counties and every built-in place have a CARI tile', () => {
  for (const { pos } of [...cleanup, ...read('/data/hazard.json'), ...read('/data/places.json')]) {
    assert(ids.includes(cell(pos).join('-')))
  }
  for (const feature of read('/data/jurisdiction.json').features) {
    const paths =
      feature.geometry.type === 'Polygon' ? feature.geometry.coordinates : feature.geometry.coordinates.flat()
    for (const path of paths) for (const pos of path) assert(ids.includes(cell(pos).join('-')))
  }
  const { regions } = read('/data/atlas.json')
  for (const [c, region] of Object.entries(regions)) {
    if (c === 'bay') continue
    assert.equal(region.land.active, cleanup.filter((s) => s.c === c && groupFor(s) === 'Active').length)
    assert.equal(
      region.land.certified,
      cleanup.filter((s) => s.c === c && groupFor(s) === 'Certified').length,
    )
    assert.match(countyPath(region.name), /^\/counties\/[a-z-]+\/$/)
    assert(cases.some((r) => sites.get(r.id).c === c))
  }
})
test('Official IDs and missing fields stay separate from editorial evidence', () => {
  for (const row of cases) {
    assert.equal(manifest.casePages[row.id], '/sites/' + row.id + '-' + row.slug + '/')
    const s = sites.get(row.id)
    assert(s && siteId(s) === row.id)
    assert(row.document.url.startsWith('https://'))
  }
  assert.equal(sites.get('07280002').id, '7280002')
  assert.equal(sites.get('60003267').city, 'San Jose')
  for (const id of ['60003977', '60003135']) {
    assert.deepEqual(sites.get(id).confirmed, [])
    assert.deepEqual(sites.get(id).media, [])
  }
})
test('Water feature search uses lines, wetland interiors and holes, never centroids', () => {
  const p = sites.get('60003267').pos
  const result = localWaters(p, load(p))
  const nearest = result.nearest[0]
  assert.equal(nearest.name, 'Thompson Creek')
  // Independent 1 km ArcGIS query at source precision gives approximately 214 m.
  assert(Math.abs(nearest.km - 0.214) < 0.006)
  assert.equal(nearest.vintage, null)
  assert.equal(nearest.published, 2017)
  assert.match(waterYear(nearest), /source published 2017/)
  for (const id of ['70000133', '60002949']) {
    const pos = sites.get(id).pos
    assert.deepEqual(localWaters(pos, load(pos)).nearest, [])
  }
  const richmond = sites.get('07280002').pos
  const water = localWaters(richmond, load(richmond))
  assert(water.nearest.some((m) => m.name === 'Baxter Creek'))
  assert.deepEqual(new Set(water.nearest.map((r) => r.kind)), new Set(['Stream', 'Open Water', 'Wetland']))
  // CARI polygon 498234 contains a hole. Test this polygon in isolation, so
  // other nested water features cannot turn the hole into a false overlap.
  const inside = [-122.9397834, 38.0838961],
    hole = [-122.9373222, 38.0820772]
  const polygonTile = load(inside)
  polygonTile.rows = polygonTile.rows.filter((row) => row[0] === 498234 && row[3].length === 2)
  assert.equal(localWaters(inside, polygonTile).nearest[0].km, 0)
  const edge = localWaters(hole, polygonTile).nearest[0].km
  assert(edge > 0.039 && edge < 0.042)
  assert.throws(() => localWaters(richmond, load(p)), /Wrong CARI tile/)
  assert.throws(() => decodePath('?'), /Invalid CARI coordinate/)
})
test('Search at seven grid vertices yields the same results from all four buffered cells', () => {
  for (const pos of [
    [-121.9, 37.4],
    [-122.3, 37.8],
    [-122.5, 37.9],
    [-122.1, 37.4],
    [-122.4, 37.8],
    [-122, 38],
    [-122.2, 38.1],
  ]) {
    const results = new Set()
    const keys = new Set()
    for (const [dx, dy] of [
      [0, 0],
      [-1e-6, 0],
      [0, -1e-6],
      [-1e-6, -1e-6],
    ]) {
      const tile = load([pos[0] + dx, pos[1] + dy])
      keys.add(tile.cell)
      tile.cell = cell(pos).join('-')
      results.add(JSON.stringify(localWaters(pos, tile).nearest.map((m) => [m.kind, m.id, m.km.toFixed(4)])))
    }
    assert.equal(keys.size, 4)
    assert.equal(results.size, 1)
  }
})
test('All CARI outlines decode to closed, non-zero rings or valid line segments', () => {
  const counters = { streams: new Set(), areas: new Set() }
  let fine = 0
  for (const key of ids) {
    const tile = read('/cari/' + key + '.json')
    for (const [id, index, , rings] of tile.rows) {
      const [kind, label, , source] = tile.metadata[index]
      assert(label && label !== 'not shown' && source)
      const stream = kind === 'Stream'
      counters[stream ? 'streams' : 'areas'].add(id)
      for (const path of rings) {
        const coords = decodePath(path)
        if (path.startsWith('!')) fine++
        const [x0, y0] = coords[0]
        let twiceArea = 0,
          px = 0,
          py = 0,
          moved = false
        for (const [x, y] of coords) {
          assert(x > -130 && x < -110 && y > 30 && y < 50)
          const u = x - x0,
            v = y - y0
          if (u || v) moved = true
          twiceArea += px * v - py * u
          px = u
          py = v
        }
        if (stream) assert(moved)
        else assert(coords.length >= 4 && !px && !py && Math.abs(twiceArea) > 1e-15)
      }
    }
  }
  assert(fine > 0)
  const counts = read('/cari/index.json').counts
  for (const kind of Object.keys(counters)) assert.equal(counters[kind].size, counts[kind].published)
})
