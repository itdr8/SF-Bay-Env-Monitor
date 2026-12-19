// Run from web/ via scripts/cari.py. Source geometry stays under ignored data/raw/.
// This is a regional, simplified redistributable derivative of CARI v3.3 (GPL-3.0-or-later).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { bbox, bboxClip, bboxPolygon, booleanIntersects } from '@turf/turf'
import { cell, halo } from '../src/waters.ts'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const raw = (name) => read('../data/raw/cari33-' + name + '.json')
const counts = {}
const tiles = new Map()
const tileKey = (x, y) => x + '-' + y
function addTile(x, y) {
  const key = tileKey(x, y)
  if (!tiles.has(key)) tiles.set(key, { cell: key, metadata: [], rows: [], index: new Map() })
}
const bounds = (x, y, h = 0) => [
  x / 10 - 124 - h,
  y / 10 + 36 - h,
  (x + 1) / 10 - 124 + h,
  (y + 1) / 10 + 36 + h,
]
function visit([west, south, east, north], h, fn) {
  const [x0, y0] = cell([west - h, south - h])
  const [x1, y1] = cell([east + h, north + h])
  for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) fn(i, j)
}
for (const f of read('public/data/jurisdiction.json').features) {
  visit(bbox(f), 0, (i, j) => {
    if (!tiles.has(tileKey(i, j)) && booleanIntersects(f, bboxPolygon(bounds(i, j, 0.00001)))) addTile(i, j)
  })
}
for (const kind of ['cleanup', 'hazard', 'places']) {
  for (const row of read('public/data/' + kind + '.json')) if (row.pos) addTile(...cell(row.pos))
}

function encode(coords, factor) {
  let x = 0,
    y = 0,
    out = factor === 1e7 ? '!' : ''
  function write(n) {
    let v = (n < 0 ? ~(n << 1) : n << 1) >>> 0
    while (v >= 32) {
      out += String.fromCharCode(95 + (v & 31))
      v >>>= 5
    }
    out += String.fromCharCode(v + 63)
  }
  // Frame the generated deltas in eight-point blocks. Long runs of tiny
  // coordinate changes can otherwise resemble credentials in text tools.
  let vertices = 0
  for (const [lng, lat] of coords) {
    if (vertices && vertices % 8 === 0) out += ','
    vertices++
    const u = Math.round(lng * factor),
      v = Math.round(lat * factor)
    write(v - y)
    write(u - x)
    x = u
    y = v
  }
  return out
}

function parts(g) {
  return g.type.startsWith('Multi') ? g.coordinates : [g.coordinates]
}

function usable(coords, stream, factor) {
  if (!coords || coords.length < (stream ? 2 : 4)) return false
  const x0 = Math.round(coords[0][0] * factor),
    y0 = Math.round(coords[0][1] * factor)
  let twiceArea = 0,
    px = 0,
    py = 0
  for (const [x, y] of coords) {
    const u = Math.round(x * factor) - x0,
      v = Math.round(y * factor) - y0
    if (stream && (u || v)) return true
    twiceArea += px * v - py * u
    px = u
    py = v
  }
  return !stream && twiceArea !== 0
}

if (process.argv.includes('--scan')) {
  for (const layer of ['streams', 'areas']) {
    const selected = new Set(raw(layer + '-ids').objectIds)
    const refine = []
    const stream = layer === 'streams'
    for (const page of raw(layer + '-inventory').pages) {
      for (const f of raw(page.replace('cari33-', '')).features) {
        if (!selected.has(f.properties.OBJECTID) || f.properties.clicklabel === 'not shown') continue
        if (
          !f.geometry?.coordinates?.length ||
          parts(f.geometry).some((c) => !usable(stream ? c : c[0], stream, 1e5))
        ) {
          refine.push(f.properties.OBJECTID)
        }
      }
    }
    writeFileSync(
      '../data/raw/cari33-' + layer + '-refine.json',
      JSON.stringify(refine.sort((a, b) => a - b)),
    )
  }
  process.exit(0)
}

function pack(feature, streams, factor) {
  const p = feature.properties
  const kind = streams ? 'Stream' : p.major_class
  if (
    !['Stream', 'Open Water', 'Wetland'].includes(kind) ||
    !p.clicklabel ||
    p.clicklabel.toLowerCase() === 'not shown'
  )
    return 'omittedClass'
  if (!feature.geometry?.coordinates?.length) return 'empty'
  const meta = [
    kind,
    p.clicklabel,
    p.source_estimatedyear || null,
    p.orig_dataset,
    p.orig_dataset_pubyear || null,
  ]
  const code = JSON.stringify(meta)
  const type = streams ? 'LineString' : 'Polygon'
  if (!feature.geometry.type.endsWith(type)) throw Error('Unexpected CARI geometry')
  let used = false,
    valid = false
  for (const coordinates of parts(feature.geometry)) {
    if (!usable(streams ? coordinates : coordinates[0], streams, factor)) continue
    valid = true
    const shape = { type, coordinates }
    const length = streams ? coordinates.length : coordinates[0]?.length
    if (!length || length < (streams ? 2 : 4)) continue
    visit(bbox(shape), halo, (x, y) => {
      const tile = tiles.get(tileKey(x, y))
      if (!tile) return
      // The artificial cut is at least 1.5 km from any in-cell pin. Keep holes.
      const clipped = length > 300 ? bboxClip(shape, bounds(x, y, 0.018)).geometry : shape
      for (const c of parts(clipped)) {
        const rings = streams ? [c] : c
        if (!usable(rings[0], streams, factor)) continue
        if (!tile.index.has(code)) {
          tile.index.set(code, tile.metadata.length)
          tile.metadata.push(meta)
        }
        const paths = rings
          .filter((r, i) => i === 0 || usable(r, false, factor))
          .map((r) => encode(r, factor))
        tile.rows.push([p.OBJECTID, tile.index.get(code), (p.name || '').trim(), paths])
        used = true
      }
    })
  }
  return used ? 'published' : valid ? 'outside' : 'degenerate'
}

const requests = []
for (const layer of ['streams', 'areas']) {
  const inventory = raw(layer + '-inventory')
  const precise = raw(layer + '-fine-inventory')
  const detail = new Map()
  for (const page of precise.pages) {
    for (const f of raw(page.replace('cari33-', '')).features) detail.set(f.properties.OBJECTID, f)
  }
  if (detail.size !== precise.count) throw Error('High-precision coverage changed')
  requests.push(...inventory.requests, ...precise.requests)
  const selected = new Set(raw(layer + '-ids').objectIds)
  const tally = {
    selected: selected.size,
    rechecked: detail.size,
    published: 0,
    omittedClass: 0,
    empty: 0,
    outside: 0,
    degenerate: 0,
  }
  if (inventory.count !== selected.size) throw Error('Selection count changed')
  for (const page of inventory.pages) {
    const rows = raw(page.replace('cari33-', '')).features
    rows.sort((a, b) => a.properties.OBJECTID - b.properties.OBJECTID)
    for (const f of rows)
      if (selected.delete(f.properties.OBJECTID)) {
        const preciseFeature = detail.get(f.properties.OBJECTID)
        tally[pack(preciseFeature ?? f, layer === 'streams', preciseFeature ? 1e7 : 1e5)]++
      }
  }
  if (selected.size) throw Error('Incomplete CARI download')
  counts[layer] = tally
  console.log(layer, tally)
}
const hashes = {}
let bytes = 0
mkdirSync('public/cari', { recursive: true })
for (const key of [...tiles.keys()].sort()) {
  const { cell, metadata, rows } = tiles.get(key)
  const body = JSON.stringify({ cell, metadata, rows })
  if (Buffer.byteLength(body) > 20e6) throw Error('Oversize tile ' + cell)
  hashes[cell] = createHash('sha256').update(body).digest('hex')
  bytes += Buffer.byteLength(body)
  writeFileSync('public/cari/' + cell + '.json', body)
}
writeFileSync(
  'public/cari/index.json',
  JSON.stringify({
    source:
      'San Francisco Estuary Institute · California Aquatic Resource Inventory (CARI) 3.3 · CDFW BIOS 2836 / 2835',
    version: '3.3 · 2026',
    coverage: 'Nine-county cells plus edge buffers, mixed source vintages',
    records: counts.streams.published + counts.areas.published,
    counts,
    cells: hashes,
    requests,
    caveats:
      'Includes named and unnamed channels, wetland and open-water polygons. Excludes hidden classes and empty geometry. Mixed source years. Approximate mapped proximity only. No survey, current flow, pollution or exposure inference.',
    license: 'GPL-3.0-or-later',
    notice: '/cari/NOTICE.txt',
  }),
)
console.log(tiles.size, 'local tiles,', (bytes / 1e6).toFixed(1), 'MB across all counties')
