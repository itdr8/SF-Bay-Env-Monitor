import {
  booleanPointInPolygon,
  featureCollection,
  lineString,
  pointToLineDistance,
  polygon,
} from '@turf/turf'
import type { Feature, FeatureCollection, LineString, Polygon } from 'geojson'
import type { Pos } from './data'

// One 0.1° square per request, with a >1 km halo in the publisher.
// No address, pin or distance is sent to the data provider.
export const halo = 0.014
export const cell = ([x, y]: Pos) => [Math.floor((x + 124) * 10 + 1e-8), Math.floor((y - 36) * 10 + 1e-8)]
export const cellPath = (p: Pos) => '/cari/' + cell(p).join('-') + '.json'
type Kind = 'Stream' | 'Wetland' | 'Open Water'
type Meta = [Kind, string, number | null, string, number | null]
export type Tile = {
  cell: string
  metadata: Meta[]
  rows: [number, number, string, string[]][]
}
export type Match = {
  name: string
  id: number
  km: number
  kind: Kind
  label: string
  vintage: number | null
  source: string
  published: number | null
}
export type Waters = {
  nearest: Match[]
  map: FeatureCollection<LineString | Polygon, { kind: Kind }>
}

// Delta-coded signed integers in base 32, latitude then longitude.
// A leading ! identifies small features re-read at 1e-7° precision.
export function decodePath(s: string): Pos[] {
  const factor = s.startsWith('!') ? 1e7 : 1e5
  let i = factor === 1e7 ? 1 : 0
  let x = 0
  let y = 0
  const coords: Pos[] = []
  function delta() {
    let v = 0,
      shift = 0,
      c
    do {
      c = s.charCodeAt(i++) - 63
      if (!(c >= 0 && c <= 63) || shift > 30) throw Error('Invalid CARI coordinate')
      v |= (c & 31) << shift
      shift += 5
    } while (c >= 32)
    return v & 1 ? ~(v >>> 1) : v >>> 1
  }
  while (i < s.length) {
    if (coords.length && coords.length % 8 === 0 && s[i++] !== ',')
      throw Error('Invalid CARI block')
    y += delta()
    x += delta()
    coords.push([x / factor, y / factor])
  }
  return coords
}

export function localWaters(pos: Pos, tile: Tile): Waters {
  if (tile.cell !== cell(pos).join('-')) throw Error('Wrong CARI tile')
  const all: Match[] = []
  const features: Feature<LineString | Polygon, { kind: Kind }>[] = []
  for (const [id, index, name, paths] of tile.rows) {
    const [kind, label, vintage, source, published] = tile.metadata[index]
    const lines = paths.map(decodePath)
    // Reject distant bounds before computing geodesic point-to-segment distances.
    let west = 180,
      east = -180,
      south = 90,
      north = -90
    for (const [x, y] of lines[0]) {
      west = Math.min(west, x)
      east = Math.max(east, x)
      south = Math.min(south, y)
      north = Math.max(north, y)
    }
    if (pos[0] < west - halo || pos[0] > east + halo || pos[1] < south - halo || pos[1] > north + halo)
      continue
    const area = kind === 'Stream' ? null : polygon(lines, { kind })
    const km =
      area && booleanPointInPolygon(pos, area)
        ? 0
        : Math.min(...lines.map((path) => pointToLineDistance(pos, lineString(path))))
    if (!(km <= 1)) continue
    features.push(area ?? lineString(lines[0], { kind }))
    all.push({ id, kind, label, km, name, vintage, source, published })
  }
  all.sort((a, b) => a.km - b.km || a.id - b.id)
  const first = (kind: Kind) => all.find((row) => row.kind === kind)
  const stream = first('Stream')
  const named = !stream?.name ? all.find((r) => r.kind === 'Stream' && r.name) : undefined
  const nearest = [stream, named, first('Wetland'), first('Open Water')].filter((r): r is Match => !!r)
  return { nearest, map: featureCollection(features) }
}

export function approximate(km: number) {
  if (km === 0) return 'Overlaps pin'
  if (km < 0.025) return '<25 m'
  return '≈' + Math.round(km * 40) * 25 + ' m'
}
export function waterName(row: Match) {
  return row.name || (row.kind === 'Stream' ? 'Unnamed channel' : 'Mapped ' + row.kind.toLowerCase())
}
export function waterYear(row: Match) {
  if (row.vintage) return ' · est. ' + row.vintage
  return row.published ? ' · source published ' + row.published : ''
}
