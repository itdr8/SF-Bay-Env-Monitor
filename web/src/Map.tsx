import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useRef, useState } from 'react'
import {
  Map as Libre,
  setWorkerUrl,
  Marker,
  type GeoJSONSource,
  type MapMouseEvent,
  type StyleSpecification,
} from 'maplibre-gl'
import { bbox, featureCollection, point, circle } from '@turf/turf'
import { Compass, LocateFixed, Minus, Plus, X } from 'lucide-react'
import {
  measuredDays,
  stationReading,
  color,
  fmt,
  get,
  info,
  short,
  type Data,
  type Metric,
  type Lever,
  type Pin,
  type Pillar,
  type Pos,
  type Site,
} from './data'
import 'maplibre-gl/dist/maplibre-gl.css'
import { colors, groupFor, siteId, type Entry } from './siteData'
import type { Waters } from './waters'

setWorkerUrl(workerUrl)
export type Camera = { pos?: Pos; zoom?: number; c?: string; files?: boolean; km?: number }
export type Lens = { on: boolean; index: number; opacity: number; date: string }
type Props = {
  d: Data
  dark: boolean
  c: string
  pillar: Pillar
  k: Metric
  y: number
  l: Lever
  pin?: Pin
  cam: Camera
  lens: Lens
  onSite: (site: Site) => void
  entries?: Entry[]
  selected?: Site
  radius?: number
  water?: Waters['map']
  waterPos?: Pos
  onPin: (pos: Pos, name?: string, source?: string, detail?: string) => void
  home: () => void
}
const centers: Record<string, Pos> = {
  '097': [-122.85, 38.52],
  '055': [-122.29, 38.51],
  '095': [-121.94, 38.26],
  '041': [-122.72, 38.07],
  '013': [-121.83, 37.974],
  '001': [-121.91, 37.62],
  '081': [-122.4, 37.39],
  '085': [-121.64, 37.2],
  '075': [-122.48, 37.75],
}
const cities: [string, number, number][] = [
  ['San Francisco', -122.48, 37.78],
  ['San Jose', -121.89, 37.34],
  ['Oakland', -122.2, 37.804],
  ['Santa Rosa', -122.71, 38.44],
  ['Napa', -122.287, 38.298],
  ['Vallejo', -122.255, 38.104],
  ['Palo Alto', -122.113, 37.413],
  ['Fairfield', -122.04, 38.25],
  ['Fremont', -121.985, 37.55],
  ['San Rafael', -122.53, 37.973],
  ['Livermore', -121.768, 37.704],
  ['Half Moon Bay', -122.43, 37.463],
]
const lineColor = '#72867d'
function basemap(d: Data, dark: boolean): StyleSpecification {
  const land = dark ? '#364744' : '#eeeade',
    water = dark ? '#152c37' : '#a9cdd3'
  const source = 'earth'
  const roads = dark ? '#b8b5a3' : '#fffcf3'
  const labels = dark ? '#f5ecda' : '#283e38'
  const typeface = ['Noto Sans Regular']
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      earth: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      dem: {
        type: 'raster-dem',
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 12,
      },
      counties: { type: 'geojson', data: d.counties },
      tint: { type: 'geojson', data: d.counties },
      sensors: { type: 'geojson', data: featureCollection([]) },
      directory: {
        type: 'geojson',
        data: featureCollection([]),
        cluster: true,
        clusterMaxZoom: 11,
        clusterRadius: 44,
      },
      radius: { type: 'geojson', data: featureCollection([]) },
      waterways: { type: 'geojson', data: featureCollection([]) },
      vicinity: { type: 'geojson', data: featureCollection([]) },
      tracts: { type: 'geojson', data: d.tracts },
      cities: {
        type: 'geojson',
        data: featureCollection(cities.map(([name, x, y]) => point([x, y], { name }))),
      },
      names: {
        type: 'geojson',
        data: featureCollection(
          Object.entries(centers)
            .filter(([c]) => c !== '075')
            .map(([c, pos]) => point(pos, { name: d.atlas.regions[c].name.toUpperCase() })),
        ),
      },
      sea: {
        type: 'geojson',
        data: featureCollection([
          point([-122.99, 37.49], { name: 'P A C I F I C   O C E A N' }),
          point([-122.175, 37.605], { name: 'San Francisco Bay' }),
        ]),
      },
    },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': land } },
      {
        id: 'forests',
        type: 'fill',
        source,
        'source-layer': 'landcover',
        paint: { 'fill-color': dark ? '#345444' : '#b4c7a3', 'fill-opacity': 0.54 },
      },
      {
        id: 'urban',
        type: 'fill',
        source,
        'source-layer': 'landuse',
        filter: ['in', 'class', 'residential', 'commercial', 'industrial'],
        paint: { 'fill-color': dark ? '#595950' : '#f4e6d5', 'fill-opacity': 0.62 },
      },
      {
        id: 'relief',
        type: 'hillshade',
        source: 'dem',
        paint: {
          'hillshade-shadow-color': dark ? '#0c1c1b' : '#5e7460',
          'hillshade-highlight-color': dark ? '#748377' : '#ffffed',
          'hillshade-accent-color': dark ? '#243936' : '#9aa989',
          'hillshade-exaggeration': 0.48,
        },
      },
      {
        id: 'tint',
        type: 'fill',
        source: 'tint',
        paint: { 'fill-color': ['get', 'shade'], 'fill-opacity': 0.36 },
      },
      {
        id: 'tract-fill',
        type: 'fill',
        source: 'tracts',
        layout: { visibility: 'none' },
        paint: { 'fill-color': ['get', 'shade'], 'fill-opacity': 0.58 },
      },
      {
        id: 'tract-lines',
        type: 'line',
        source: 'tracts',
        minzoom: 9,
        layout: { visibility: 'none' },
        paint: { 'line-color': land, 'line-width': 0.6, 'line-opacity': 0.65 },
      },
      {
        id: 'rivers',
        type: 'line',
        source,
        'source-layer': 'waterway',
        paint: { 'line-color': water, 'line-width': 1.1 },
      },
      { id: 'water', type: 'fill', source, 'source-layer': 'water', paint: { 'fill-color': water } },
      {
        id: 'shore',
        type: 'line',
        source,
        'source-layer': 'water',
        paint: { 'line-color': dark ? '#62817a' : '#83aeb2', 'line-opacity': 0.74, 'line-width': 0.85 },
      },
      {
        id: 'local',
        type: 'line',
        source,
        'source-layer': 'transportation',
        minzoom: 10,
        paint: {
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.3, 16, 4],
          'line-color': roads,
          'line-opacity': dark ? 0.35 : 0.74,
        },
      },
      {
        id: 'roads',
        type: 'line',
        source,
        'source-layer': 'transportation',
        filter: ['in', 'class', 'motorway', 'trunk', 'primary'],
        paint: {
          'line-color': roads,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.6, 10, 1.45, 15, 6],
          'line-opacity': dark ? 0.49 : 0.94,
        },
      },
      {
        id: 'buildings',
        type: 'fill',
        source,
        'source-layer': 'building',
        minzoom: 14,
        paint: { 'fill-color': lineColor, 'fill-opacity': 0.3 },
      },
      {
        id: 'boundary',
        type: 'line',
        source: 'counties',
        paint: {
          'line-color': dark ? '#f4edd8' : '#516b61',
          'line-width': 1.2,
          'line-opacity': 0.76,
          'line-dasharray': [3, 2],
        },
      },
      {
        id: 'chosen',
        type: 'line',
        source: 'counties',
        filter: ['==', 'c', ''],
        paint: { 'line-color': dark ? '#edc388' : '#1c554e', 'line-width': 2.2 },
      },
      {
        id: 'sea-name',
        type: 'symbol',
        source: 'sea',
        maxzoom: 10,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': typeface,
          'text-rotate': -22,
          'text-size': 12,
          'text-letter-spacing': 0.1,
        },
        paint: { 'text-color': dark ? '#9dc3c9' : '#447783', 'text-opacity': 0.85 },
      },
      {
        id: 'towns',
        type: 'symbol',
        source: 'cities',
        maxzoom: 10,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['match', ['get', 'name'], ['San Francisco', 'Oakland', 'San Jose'], 14, 11],
          'text-anchor': ['match', ['get', 'name'], 'San Francisco', 'right', 'Oakland', 'left', 'bottom'],
          'text-offset': [
            'match',
            ['get', 'name'],
            'San Francisco',
            ['literal', [-0.28, 0]],
            'Oakland',
            ['literal', [0.35, 0]],
            ['literal', [0, -0.85]],
          ],
          'text-padding': 3,
        },
        paint: { 'text-color': labels, 'text-halo-width': 1.6, 'text-halo-color': land },
      },
      {
        id: 'county-name',
        type: 'symbol',
        source: 'names',
        maxzoom: 10,
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 11,
          'text-letter-spacing': 0.19,
          'text-font': typeface,
        },
        paint: { 'text-color': labels, 'text-halo-width': 1, 'text-halo-color': land },
      },
      {
        id: 'places',
        type: 'symbol',
        source,
        'source-layer': 'place',
        minzoom: 10,
        filter: ['in', 'class', 'city', 'suburb', 'town', 'village', 'neighbourhood'],
        layout: {
          'text-field': ['get', 'name'],
          'text-size': ['match', ['get', 'class'], 'city', 16, 12],
          'text-font': ['Noto Sans Bold'],
        },
        paint: { 'text-color': labels, 'text-halo-width': 1.4, 'text-halo-color': land },
      },
      {
        id: 'streets',
        type: 'symbol',
        source,
        'source-layer': 'transportation_name',
        minzoom: 12,
        layout: {
          'text-field': ['get', 'name'],
          'symbol-placement': 'line',
          'text-font': typeface,
          'text-size': 11,
        },
        paint: { 'text-color': labels, 'text-halo-width': 1.3, 'text-halo-color': land },
      },
      {
        id: 'aquatic-areas',
        type: 'fill',
        source: 'waterways',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: {
          'fill-color': ['case', ['==', ['get', 'kind'], 'Wetland'], '#529979', '#4285a1'],
          'fill-opacity': 0.47,
        },
      },
      {
        id: 'channels',
        type: 'line',
        source: 'waterways',
        paint: {
          'line-color': [
            'case',
            ['==', ['get', 'kind'], 'Wetland'],
            dark ? '#9fdaba' : '#276e4e',
            dark ? '#8fd6f0' : '#216887',
          ],
          'line-width': ['case', ['==', ['geometry-type'], 'LineString'], 2.6, 0.9],
        },
      },
      {
        id: 'vicinity',
        type: 'line',
        source: 'vicinity',
        paint: { 'line-color': dark ? '#a6d7ea' : '#296d87', 'line-width': 1.5, 'line-dasharray': [3, 3] },
      },
      {
        id: 'radius-area',
        type: 'fill',
        source: 'radius',
        paint: { 'fill-color': dark ? '#8edbc3' : '#086657', 'fill-opacity': 0.07 },
      },
      {
        id: 'radius-ring',
        type: 'line',
        source: 'radius',
        paint: { 'line-color': dark ? '#a8f7e6' : '#116656', 'line-dasharray': [3, 2], 'line-width': 2 },
      },
      {
        id: 'file-points',
        type: 'circle',
        source: 'directory',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 3.7, 13, 5.4],
          'circle-color': ['get', 'shade'],
          'circle-stroke-color': '#fffdf5',
          'circle-stroke-width': 1.6,
        },
      },
      {
        id: 'file-bubbles',
        type: 'circle',
        source: 'directory',
        filter: ['has', 'point_count'],
        paint: {
          'circle-radius': ['step', ['get', 'point_count'], 11, 10, 13, 100, 16, 1000, 19],
          'circle-color': dark ? '#b4e0cd' : '#15594f',
          'circle-opacity': 0.94,
          'circle-stroke-color': dark ? '#25423f' : '#fffdf5',
          'circle-stroke-width': 1.7,
        },
      },
      {
        id: 'file-numbers',
        type: 'symbol',
        source: 'directory',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['to-string', ['get', 'point_count']],
          'text-allow-overlap': true,
          'text-ignore-placement': true,
          'text-font': ['Noto Sans Bold'],
          'text-size': 11,
        },
        paint: { 'text-color': dark ? '#163d35' : '#fffdf5' },
      },
      {
        id: 'halo',
        type: 'circle',
        source: 'sensors',
        paint: {
          'circle-radius': ['+', 4, ['get', 'radius']],
          'circle-color': ['get', 'shade'],
          'circle-opacity': ['case', ['==', ['get', 'partial'], true], 0, 0.19],
        },
      },
      {
        id: 'points',
        type: 'circle',
        source: 'sensors',
        paint: {
          'circle-radius': ['get', 'radius'],
          'circle-color': ['get', 'shade'],
          'circle-stroke-width': 1.8,
          'circle-stroke-color': ['case', ['==', ['get', 'partial'], true], '#737d81', '#fffef6'],
          'circle-opacity': ['case', ['==', ['get', 'partial'], true], 0, 1],
        },
      },
    ],
  }
}
function coords(cam: Camera, d: Data, el: HTMLElement) {
  const mobile = el.clientWidth < 760
  const pad = mobile
    ? {
        top: cam.files ? 133 : 114,
        left: 24,
        bottom: cam.files
          ? Math.min(el.clientHeight - 138, Math.round(el.clientHeight * 0.49) + 70)
          : cam.pos
            ? Math.min(el.clientHeight - 138, Math.round(el.clientHeight * 0.45) + 124)
            : 270,
        right: 24,
      }
    : { left: Math.min(412, el.clientWidth * 0.34), right: 80, top: 73, bottom: cam.files ? 52 : 123 }
  const width = el.clientWidth - pad.left - pad.right
  const height = Math.max(cam.files ? 64 : 200, el.clientHeight - pad.top - pad.bottom)
  const scale = Math.min(height / (cam.files ? 2.42 : 2.04), width / 2.38)
  let zoom = Math.log2((360 * scale) / 512)
  let center: Pos = [-122.23, 37.89]
  if (cam.c && cam.c !== 'bay') {
    const feat = d.counties.features.find((f) => f.properties.c === cam.c)!
    const [w, s, e, n] = bbox(feat)
    center = cam.c === '075' ? [-122.438, 37.76] : [(w + e) / 2, (s + n) / 2]
    zoom =
      cam.c === '075' ? 11.1 : Math.log2((360 * Math.min(width / (e - w), (height * 0.78) / (n - s))) / 620)
  }
  if (cam.pos && cam.km) {
    const spanKm = 40075 * Math.cos((cam.pos[1] * Math.PI) / 180)
    zoom = Math.log2((spanKm * Math.min(height, width)) / (512 * cam.km * 2.18))
  }
  return {
    center: cam.pos || center,
    zoom: cam.zoom ?? zoom,
    offset: [(pad.left - pad.right) / 2, (pad.top - pad.bottom) / 2] as Pos,
  }
}
export default function MapView(props: Props) {
  const { d, dark, c, pillar, k, y, l, pin, cam, lens, entries, selected, radius } = props
  const container = useRef<HTMLDivElement>(null),
    map = useRef<Libre | null>(null),
    latest = useRef(props)
  const [ready, setReady] = useState(0)
  const [tip, setTip] = useState<{ x: number; y: number; name: string; text: string }>()
  const [warning, setWarning] = useState('')
  const [fallback, setFallback] = useState(false)
  latest.current = props
  useEffect(() => {
    const el = container.current!
    let m: Libre
    try {
      m = new Libre({
        container: el,
        style: basemap(d, dark),
        center: [-122.23, 37.89],
        zoom: 8,
        minZoom: 6,
        maxZoom: 17,
        attributionControl: false,
        renderWorldCopies: false,
        dragRotate: false,
        touchPitch: false,
        pitchWithRotate: false,
      })
    } catch {
      setFallback(true)
      return
    }
    map.current = m
    m.touchZoomRotate.disableRotation()
    const fly = () => m.easeTo({ ...coords(latest.current.cam, d, el), duration: 0 })
    fly()
    m.on('style.load', () => {
      setReady((v) => v + 1)
      setWarning('')
    })
    m.on('error', (event) => {
      const id = 'sourceId' in event ? event.sourceId : null
      if (id === 'dem') return
      if (id === 'sat') setWarning('NASA tile unavailable. Try another date.')
      else if (id === 'earth') setWarning('Some basemap tiles are unavailable.')
      else setWarning('A map layer could not load.')
    })
    const feature = (e: MapMouseEvent) =>
      m.getLayer('points')
        ? m.queryRenderedFeatures(e.point, { layers: ['points', 'file-points', 'file-bubbles'] })[0]
        : null
    m.on('mousemove', (e) => {
      const f = feature(e)
      m.getCanvas().style.cursor = f ? 'pointer' : 'crosshair'
      if (f?.properties.cluster)
        setTip({
          x: e.point.x,
          y: e.point.y,
          name: f.properties.point_count + ' grouped records',
          text: 'Zoom in to inspect sites',
        })
      else if (f) setTip({ x: e.point.x, y: e.point.y, name: f.properties.name, text: f.properties.text })
      else setTip(undefined)
    })
    m.on('mouseout', () => setTip(undefined))
    m.on('click', (e) => {
      const f = feature(e)
      if (f?.properties.cluster && f.geometry.type === 'Point') {
        const pos = f.geometry.coordinates.slice(0, 2) as Pos
        const entries = latest.current.entries
        const target = m.getSource('directory') as GeoJSONSource
        void target
          .getClusterExpansionZoom(f.properties.cluster_id)
          .then((zoom) => {
            if (latest.current.entries !== entries || map.current !== m) return
            m.easeTo({
              ...coords({ pos, zoom: Math.min(zoom + 0.35, 16), files: true }, d, el),
              duration: window.matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 540,
            })
          })
          .catch(() => setTip(undefined))
      } else if (f?.properties.siteKey) {
        const site = latest.current.d.sites.find((x) => x.id === f.properties.siteKey)
        if (site) latest.current.onSite(site)
      } else if (f && f.geometry.type === 'Point')
        latest.current.onPin(
          [Number(f.properties.x), Number(f.properties.y)],
          f.properties.name,
          f.properties.source,
          f.properties.text,
        )
      else latest.current.onPin([e.lngLat.lng, e.lngLat.lat])
      setTip(undefined)
    })
    window.addEventListener('resize', fly)
    return () => {
      window.removeEventListener('resize', fly)
      m.remove()
      map.current = null
    }
  }, [d, dark])
  useEffect(() => {
    if (map.current)
      map.current.flyTo({
        ...coords(cam, d, container.current!),
        duration: window.matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 1150,
        essential: false,
      })
  }, [cam, d])
  useEffect(() => {
    if (!selected || !map.current) return
    const el = document.createElement('div')
    el.className = 'selected-site'
    el.style.color = colors[groupFor(selected)]
    el.setAttribute('aria-label', 'Selected site ' + siteId(selected))
    const label = document.createElement('span')
    label.textContent = short(selected.name)
    el.appendChild(label)
    const marker = new Marker({ element: el }).setLngLat(selected.pos).addTo(map.current)
    return () => {
      marker.remove()
    }
  }, [selected, ready, dark])
  useEffect(() => {
    if (!pin || !map.current) return
    const el = document.createElement('div')
    el.className = 'pin'
    const marker = new Marker({ element: el, anchor: 'bottom' }).setLngLat(pin.pos).addTo(map.current)
    return () => {
      marker.remove()
    }
  }, [pin, ready, dark])
  useEffect(() => {
    const m = map.current
    if (!m || !ready || !m.getLayer('channels')) return
    void (m.getSource('waterways') as GeoJSONSource).setData(props.water ?? featureCollection([]))
    void (m.getSource('vicinity') as GeoJSONSource).setData(
      props.water && props.waterPos
        ? circle(props.waterPos, 1, { units: 'kilometers', steps: 96 })
        : featureCollection([]),
    )
  }, [props.water, props.waterPos, ready, dark])
  useEffect(() => {
    const m = map.current
    if (!m || !ready || !m.getLayer('points')) return
    const land = pillar === 'Land',
      tract = land && !entries && (k === 'pct' || k === 'pollution')
    void (m.getSource('radius') as GeoJSONSource).setData(
      radius && pin ? circle(pin.pos, radius, { units: 'kilometers', steps: 96 }) : featureCollection([]),
    )
    m.setFilter('chosen', ['==', 'c', c])
    m.setLayoutProperty('tract-fill', 'visibility', tract ? 'visible' : 'none')
    m.setLayoutProperty('tract-lines', 'visibility', tract ? 'visible' : 'none')
    if (tract)
      void (m.getSource('tracts') as GeoJSONSource).setData({
        ...d.tracts,
        features: d.tracts.features.map((f) => ({
          ...f,
          properties: { shade: color(k, f.properties[k]) },
        })),
      })
    void (m.getSource('tint') as GeoJSONSource).setData({
      ...d.counties,
      features: d.counties.features.map((f) => ({
        ...f,
        properties: { shade: color(k, get(d, f.properties.c, y, k, l)) },
      })),
    })
    m.setPaintProperty('tint', 'fill-opacity', tract || entries ? 0 : lens.on ? 0.08 : dark ? 0.47 : 0.34)
    const points = []
    if (land) {
      for (const s of entries ? entries.map((r) => r.site) : d.sites) {
        const haz = !!s.haz
        if (!entries) {
          if (!haz && s.status !== 'Active' && !s.status.startsWith('Certified')) continue
          if (
            (k === 'active' && (haz || s.status !== 'Active')) ||
            (k === 'certified' && (haz || !s.status.startsWith('Certified')))
          )
            continue
        }
        points.push(
          point(s.pos, {
            siteKey: s.id,
            partial: false,
            x: s.pos[0],
            y: s.pos[1],
            name: short(s.name || s.id),
            source: 'DTSC',
            text: [siteId(s), s.type, s.status, s.date && (haz ? 'Permit ' : 'Status ') + s.date]
              .filter(Boolean)
              .join(' · '),
            shade: colors[groupFor(s)],
            radius: entries && entries.length < 120 ? 5 : 3.3,
          }),
        )
      }
    } else if (y <= 2025) {
      for (const s of pillar === 'Air' ? d.air : d.waters) {
        const row = s.years[y],
          v = row?.[k]
        if (v == null) continue
        const n = measuredDays(row, k)
        const accepted = stationReading(row, k)
        const partial = accepted == null
        const sample = partial
          ? 'Partial · ' + n + ' days · excluded'
          : n + ' days' + (k === 'high' ? ' · annualized' : '')
        points.push(
          point(s.pos, {
            x: s.pos[0],
            y: s.pos[1],
            name: s.name,
            siteKey: '',
            partial,
            source: s.source,
            text: `${s.id} · ${y} · ${info[k][0]} ${fmt(accepted ?? v)} ${info[k][1]} · ${sample}`,
            shade: color(k, accepted),
            radius: pillar === 'Air' ? 6 : 4.4,
          }),
        )
      }
    }
    const group = entries && entries.length > 30
    const features = featureCollection(points)
    void (m.getSource('sensors') as GeoJSONSource).setData(group ? featureCollection([]) : features)
    void (m.getSource('directory') as GeoJSONSource).setData(group ? features : featureCollection([]))
  }, [d, pillar, c, k, y, l, ready, dark, lens.on, entries, radius, pin])
  useEffect(() => {
    const m = map.current
    if (!m || !ready || !m.getLayer('boundary')) return
    if (m.getLayer('sat')) m.removeLayer('sat')
    if (m.getSource('sat')) m.removeSource('sat')
    if (!lens.on) return
    const item = d.imagery[lens.index]
    m.addSource('sat', {
      type: 'raster',
      tileSize: 256,
      tiles: [item.url.replace('{date}', lens.date)],
      maxzoom: item.zoom,
    })
    m.addLayer(
      { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-opacity': lens.opacity / 100 } },
      'boundary',
    )
  }, [ready, dark, lens.index, lens.on, lens.date, d])
  useEffect(() => {
    const m = map.current
    if (m?.getLayer('sat')) m.setPaintProperty('sat', 'raster-opacity', lens.opacity / 100)
  }, [lens.opacity])
  return (
    <>
      <div ref={container} className="map" aria-label="Interactive map of the nine Bay Area counties" />
      {fallback && (
        <div className="map-error">WebGL unavailable. Explore the data with search and the timeline.</div>
      )}
      {warning && (
        <button className="warning" onClick={() => setWarning('')}>
          {warning}
          <X size={13} />
        </button>
      )}
      {tip && (
        <div
          className="map-tip paper"
          style={{
            left: Math.min(window.innerWidth - 255, Math.max(8, tip.x - 100)),
            top: Math.max(5, tip.y - 90),
          }}
        >
          <b>{tip.name}</b>
          <div>{tip.text}</div>
        </div>
      )}
      <div className="map-tools">
        <button onClick={props.home} title="Fit Bay Area" aria-label="Fit Bay Area">
          <LocateFixed />
        </button>
        <div className="zoom">
          <button aria-label="Zoom in" onClick={() => map.current?.zoomIn()}>
            <Plus />
          </button>
          <button aria-label="Zoom out" onClick={() => map.current?.zoomOut()}>
            <Minus />
          </button>
        </div>
        <button title="Reset north" onClick={() => map.current?.resetNorth()} aria-label="Reset north">
          <Compass />
        </button>
      </div>
    </>
  )
}
