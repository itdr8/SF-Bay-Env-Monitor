import { bbox, booleanPointInPolygon, distance } from '@turf/turf'
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson'

export type Pos = [number, number]
export type Lever = [number, number, number]
export type Pillar = 'Air' | 'Land' | 'Water'
export type Mode = 'Explore' | 'Compare' | 'Simulator' | 'Stories' | 'Sources' | 'Files'
export type Place = { name: string; pos: Pos; c: string }
export type Pin = Place & { source?: string; detail?: string }
export type Metric =
  'pm' | 'no2' | 'ozone' | 'peak' | 'high' | 'temp' | 'do' | 'active' | 'pct' | 'pollution' | 'certified'
export type Annual = Record<string, number>
export type Station = Place & {
  id: string
  years: Record<number, Annual>
  source: string
  last?: Record<string, [string, number]>
}
export type Site = Place & {
  haz?: boolean
  city: string
  uses?: string[]
  media?: string[]
  confirmed?: string[]
  potential?: string[]
  confirmedNotes?: string[]
  potentialNotes?: string[]
  restricted?: boolean | null
  id: string
  type: string
  status: string
  date: string | null
  expires?: string
}
type Area = {
  name: string
  observed: Record<number, Annual>
  forecast: Partial<Record<Metric, Record<number, number[]>>>
  land: Annual
}
type Atlas = { regions: Record<string, Area>; sensitivity: Partial<Record<Metric, Lever>>; damping: number }
type Tract = {
  geoid: string
  c: string
  pct: number | null
  pollution: number | null
  diesel: number | null
  pm: number | null
}
type Areas<P> = FeatureCollection<Polygon | MultiPolygon, P>
type County = { name: string; c: string }
type Imagery = { id: string; url: string; name: string; zoom: number }
export type Source = {
  source: string
  version: string
  file: string
  coverage: string | string[]
  caveats: string
  records: number
  excluded?: number
  activeExcluded?: number
  requests: { url: string; fetched: string }[]
}
export type Data = {
  atlas: Atlas
  tracts: Areas<Tract>
  counties: Areas<County>
  jurisdiction: Areas<County>
  air: Station[]
  waters: Station[]
  sites: Site[]
  places: Place[]
  imagery: Imagery[]
  satellite: { start: string; title: string }[]
  sources: Source[]
  casePages: Record<string, string>
}

export const years = Array.from({ length: 16 }, (_, i) => 2016 + i)
export const landmarks: Place[] = [
  { name: 'Golden Gate Bridge', pos: [-122.4783, 37.8199], c: '075' },
  { name: 'Embarcadero', pos: [-122.3935, 37.7955], c: '075' },
  { name: 'Port of Oakland', pos: [-122.3077, 37.7973], c: '001' },
  { name: 'Cupertino', pos: [-122.0322, 37.323], c: '085' },
  { name: 'Napa Valley', pos: [-122.36, 38.402], c: '055' },
  { name: 'Half Moon Bay', pos: [-122.4286, 37.4636], c: '081' },
  { name: 'Point Reyes', pos: [-123.0231, 37.996], c: '041' },
  { name: 'Richmond', pos: [-122.3477, 37.9358], c: '013' },
]
export const info: Record<Metric, [string, string, string]> = {
  pm: ['PM₂.₅', 'µg/m³', 'Fine particles'],
  no2: ['NO₂', 'ppb', 'Nitrogen dioxide'],
  ozone: ['O₃', 'ppb', 'Ozone · maximum 8 h'],
  peak: ['Peak PM₂.₅', 'µg/m³', 'Mean of station peaks'],
  high: ['High PM days', 'days', 'PM₂.₅ ≥ 35.5 µg/m³'],
  temp: ['Temperature', '°C', 'Water temperature'],
  do: ['Dissolved oxygen', 'mg/L', 'Dissolved oxygen'],
  active: ['Active sites', 'sites', 'Active cleanup records'],
  pct: ['Burden', '/ 100', 'CalEnviroScreen percentile'],
  pollution: ['Pollution', '/ 100', 'Pollution burden percentile'],
  certified: ['Certified', 'sites', 'Certified cleanup records'],
}
export const groups: Record<Pillar, Metric[]> = {
  Air: ['pm', 'no2', 'ozone', 'peak', 'high'],
  Land: ['pct', 'active', 'pollution', 'certified'],
  Water: ['do', 'temp'],
}
export const titles = { Air: 'Air quality', Land: 'Land burden', Water: 'Water quality' }
export const countyPath = (name: string) => '/counties/' + name.toLowerCase().replaceAll(' ', '-') + '/'
export const fmt = (v?: number | null, places = 1) =>
  v == null || !Number.isFinite(v)
    ? '—'
    : v.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places })
export const display = (k: Metric, v?: number | null) => fmt(v, k === 'active' || k === 'certified' ? 0 : 1)
export const short = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
export const zero: Lever = [0, 0, 0]
export function get(
  d: Data,
  c: string,
  y: number,
  k: Metric,
  l: Lever = zero,
  band = 0,
): number | undefined {
  const r = d.atlas.regions[c]
  if (!r) return
  if (c === 'bay' && y <= 2025 && r.observed[y]?.[k + 'Counties'] < 3) return undefined
  const value = r.land[k] ?? (y <= 2025 ? r.observed[y]?.[k] : r.forecast[k]?.[y]?.[band])
  if (value == null || y <= 2025) return value
  const change =
    (d.atlas.sensitivity[k] ?? zero).reduce((s, v, i) => s + (v * l[i]) / 100, 0) *
    Math.max(0, (y - (k === 'active' ? 2026 : 2025)) / (k === 'active' ? 5 : 6))
  return Math.max(0, k === 'do' ? value + change : value * (1 + change))
}
export const scales: Record<Metric, number[]> = {
  pm: [5, 7, 9, 12],
  no2: [4, 7, 10, 13],
  ozone: [30, 35, 40, 45],
  high: [1, 3, 7, 15],
  peak: [25, 50, 90, 140],
  do: [6, 7, 8, 9],
  temp: [12, 15, 18, 21],
  active: [10, 20, 40, 70],
  certified: [15, 30, 60, 90],
  pct: [20, 40, 60, 80],
  pollution: [20, 40, 60, 80],
}
export const ramp = ['#11675f', '#52957c', '#d2b563', '#d68247', '#ae4d38']
export function palette(k: Metric) {
  return k === 'do' ? ['#af6043', '#d6a960', '#74b7ac', '#338b9c', '#205675'] : ramp
}
export function color(k: Metric, value?: number | null) {
  if (value == null) return '#9ca6a1'
  return palette(k)[scales[k].filter((n) => value >= n).length]
}

export async function load(): Promise<Data> {
  async function read(name: string) {
    const response = await fetch('/data/' + name + '.json')
    if (!response.ok) throw Error(name)
    return response.json()
  }
  const [
    atlas,
    tracts,
    counties,
    jurisdiction,
    air,
    water,
    ceden,
    cruise,
    cleanup,
    hazard,
    places,
    imagery,
    satellite,
    manifest,
  ] = await Promise.all(
    [
      'atlas',
      'tracts',
      'counties',
      'jurisdiction',
      'air',
      'water',
      'ceden',
      'cruise',
      'cleanup',
      'hazard',
      'places',
      'imagery',
      'satellite',
      'data_manifest',
    ].map(read),
  )
  for (const collection of [tracts, jurisdiction]) for (const f of collection.features) f.bbox = bbox(f)
  for (const site of hazard) site.haz = true
  for (const [stations, source] of [
    [air, 'EPA'],
    [water, 'USGS NWIS'],
    [ceden, 'CEDEN'],
    [cruise, 'USGS Bay'],
  ])
    for (const s of stations) s.source = source
  return {
    atlas,
    tracts,
    counties,
    jurisdiction,
    air,
    waters: [...cruise, ...ceden, ...water],
    sites: [...cleanup, ...hazard],
    places,
    imagery,
    satellite,
    sources: manifest.datasets,
    casePages: manifest.casePages ?? {},
  }
}
export function county(d: Data, pos: Pos) {
  return d.jurisdiction.features.find((f) => booleanPointInPolygon(pos, f))?.properties.c
}
export function nearby<T extends Place>(list: T[], pos: Pos) {
  return list.map((item) => ({ item, km: distance(pos, item.pos) })).sort((a, b) => a.km - b.km)
}
export function passport(d: Data, pin: Pin) {
  const pos = pin.pos
  const tract = d.tracts.features.find((t) => booleanPointInPolygon(pos, t))?.properties
  const sites = nearby(d.sites, pos)
  const air = nearby(
    d.air.filter((s) => s.years[2025]?.pmN >= 90),
    pos,
  )[0]
  const water = nearby(d.waters, pos)[0]
  const active = sites.filter(({ item, km }) => km <= 5 && item.status === 'Active').length
  const badge =
    active >= 5
      ? 'Cleanup crossroads'
      : (tract?.pollution ?? 0) >= 75
        ? 'Pollution watch'
        : air.item.years[2025].ozone >= 40
          ? 'Ozone pocket'
          : water.km <= 1
            ? 'Waterside observer'
            : air.item.years[2025].pm < 7
              ? 'Clear-air pocket'
              : 'Bay explorer'
  return { tract, air, water, sites, active, badge }
}
export function grade(d: Data, c: string, l: Lever, pct?: number | null) {
  // Region-relative screening score. One point per percentage point below/above
  // the 2016–25 regional typical levels, with a small inventory component.
  const ratio = (k: Metric) => {
    const baseline = years
      .slice(0, 10)
      .map((y) => get(d, 'bay', y, k)!)
      .filter(Number.isFinite)
    return (get(d, c, 2031, k, l) ?? NaN) / (baseline.reduce((a, b) => a + b, 0) / baseline.length)
  }
  const value =
    65 +
    (50 - (pct ?? 50)) / 10 +
    35 * (1 - ratio('pm')) +
    20 * (1 - ratio('no2')) +
    25 * (ratio('do') - 1) +
    20 * (1 - (get(d, c, 2031, 'active', l) ?? 0) / Math.max(1, d.atlas.regions[c].land.active))
  if (!Number.isFinite(value)) return '—'
  return (
    (value >= 85 ? 'A' : value >= 70 ? 'B' : value >= 55 ? 'C' : 'D') +
    ' · ' +
    Math.max(0, Math.min(100, Math.round(value))) +
    '/100'
  )
}

export const minDays = (k: Metric) => (['peak', 'high'].includes(k) ? 270 : groups.Air.includes(k) ? 90 : 1)
export const measuredDays = (row: Annual | undefined, k: Metric) =>
  row?.[(['peak', 'high'].includes(k) ? 'pm' : k) + 'N'] ?? 0
export function stationReading(row: Annual | undefined, k: Metric) {
  if (row?.[k] == null || measuredDays(row, k) < minDays(k)) return undefined
  return k === 'high' ? (365 * row.high) / row.pmN : row[k]
}
function average(values: number[]) {
  return values.reduce((a, b) => a + b, 0) / values.length
}
function middle(values: number[]) {
  values.sort((a, b) => a - b)
  return (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2
}
// Rebuild both endpoints from the same stations, retaining the county weighting.
export function matchedChange(d: Data, c: string, y: number, k: Metric) {
  if (y <= 2016 || y > 2025 || groups.Land.includes(k)) return
  const water = groups.Water.includes(k)
  const pairs = new Map<string, [number[], number[]]>()
  let count = 0
  for (const s of water ? d.waters : d.air) {
    if ((c !== 'bay' && s.c !== c) || s.source === 'USGS NWIS') continue
    const start = stationReading(s.years[2016], k),
      end = stationReading(s.years[y], k)
    if (start == null || end == null) continue
    const group = pairs.get(s.c) ?? [[], []]
    group[0].push(start)
    group[1].push(end)
    pairs.set(s.c, group)
    count++
  }
  if (!count || (c === 'bay' && pairs.size < 6)) return
  const agg = water ? middle : average
  const endpoint = (i: 0 | 1) => average([...pairs.values()].map((p) => agg(p[i])))
  const base = endpoint(0),
    now = endpoint(1)
  if (base <= 0) return
  return { base, now, pct: Math.round((now / base - 1) * 100), count, counties: pairs.size }
}

export function modelSupport(d: Data, c: string, k: Metric) {
  const r = d.atlas.regions[c]
  const base = years.filter(
    (n) => n <= 2025 && r.observed[n][k] != null && (c !== 'bay' || r.observed[n][k + 'Counties'] >= 3),
  )
  return base.length + ' of 10 years · last ' + (base.at(-1) ?? 'unavailable')
}
