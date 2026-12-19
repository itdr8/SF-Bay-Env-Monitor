import { bbox, simplify, distance } from '@turf/turf'

export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
export const fmt = (val, digits = 1) =>
  val == null
    ? '—'
    : val.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })
const path = (shape, project, close = true) => {
  const lines =
    shape.type === 'MultiPolygon'
      ? shape.coordinates.flat()
      : shape.type === 'Polygon'
        ? shape.coordinates
        : [shape.coordinates]
  return lines
    .map((ring) => 'M' + ring.map((p) => project(p).join(',')).join('L') + (close ? 'Z' : ''))
    .join('')
}
const svg = (
  label,
  content,
) => `<svg viewBox="0 0 520 370" role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg">
  <defs><pattern id="grid" width="34" height="34" patternUnits="userSpaceOnUse">
    <path d="M34 0H0V34" fill="none" stroke="#628680" stroke-opacity=".23" stroke-width="1"/></pattern></defs>
  <rect width="520" height="370" fill="#e1efeb"/><rect width="520" height="370" fill="url(#grid)"/>
  ${content}
  <g transform="translate(479 32)" fill="#204a44">
    <text text-anchor="middle" font-size="11" y="-3">N</text>
    <path d="M0 3L-5 22L0 18L5 22Z"/></g>
</svg>`
const point = ([x, y], r, fill, stroke = '#fffcf2') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`

export function regionalPlate(boundaries, active) {
  const land = simplify(boundaries, { tolerance: 0.0027, highQuality: true })
  const [west, south, east, north] = bbox(land)
  const rx = (west + east) / 2,
    ry = (south + north) / 2
  const scale = 335 / (north - south)
  const factor = Math.cos((ry * Math.PI) / 180)
  const project = ([x, y]) => [
    Math.round(260 + (x - rx) * scale * factor),
    Math.round(185 - (y - ry) * scale),
  ]
  const shapes = land.features.map((f) => ({ ...f.properties, d: path(f.geometry, project) }))
  const hints = {
    '001': [-121.9, 37.67],
    '013': [-121.94, 37.97],
    '041': [-122.78, 38.06],
    '055': [-122.31, 38.55],
    '075': [-122.45, 37.76],
    '081': [-122.38, 37.39],
    '085': [-121.72, 37.17],
    '095': [-121.91, 38.25],
    '097': [-122.98, 38.5],
  }
  return (code, sites = false) => {
    const name = shapes.find((f) => f.c === code)?.name
    const title = name
      ? name + ' County highlighted within the Bay Area'
      : sites
        ? 'Active cleanup records across the nine counties'
        : 'Nine San Francisco Bay Area counties'
    const km = Math.round((25 / 111.2) * scale)
    const landPaths = shapes
      .map(
        (f) =>
          `<path d="${f.d}" fill="${f.c === code ? '#296d5d' : '#f9f6eb'}" stroke="#62877d" stroke-width="1" stroke-linejoin="round" fill-rule="evenodd"/>`,
      )
      .join('')
    const labels = shapes
      .map((f) => {
        const [x, y] = project(hints[f.c])
        const left = ['075', '081', '041', '097'].includes(f.c)
        const end = left ? 104 : 412
        const yy = {
          '013': 176,
          '001': 221,
          '095': 133,
          '055': 77,
          '085': 306,
          '075': 210,
          '041': 137,
          '081': 272,
          '097': 59,
        }[f.c]
        return `<path d="M${x} ${y} L${left ? end + 20 : end - 20} ${yy}H${end}" fill="none" stroke="#647e76" stroke-width=".9"/>
        ${point([x, y], f.c === code ? 5 : 2.8, f.c === code ? '#da6c37' : '#54766a')}
        <text x="${end + (left ? -5 : 5)}" y="${yy + 4}" text-anchor="${left ? 'end' : 'start'}" fill="#173f38" font-size="11.5" font-weight="${f.c === code ? 700 : 500}">${esc(f.name)}</text>`
      })
      .join('')
    const marks = sites
      ? active.map((s) => point(project(s.pos), 2.45, '#b65131', '#fff5e7')).join('')
      : labels
    return svg(
      title,
      `${landPaths}${marks}
      <text x="54" y="322" font-family="Georgia, serif" font-size="14" font-style="italic" fill="#486f6a" transform="rotate(-16 54 322)">Pacific Ocean</text>
      <path d="M28 335v6h${km}v-6" fill="none" stroke="#375b54" stroke-width="1.5"/>
      <text x="${34 + km}" y="345" font-size="11" fill="#375b54">25 km</text>`,
    )
  }
}

export function neighborhoodPlate(site, water, cleanup) {
  const [x0, y0] = site.pos
  const h = Math.cos((y0 * Math.PI) / 180) * 111.195
  const project = ([x, y]) => [
    Math.round(260 + (x - x0) * h * 151),
    Math.round(185 - (y - y0) * 111.195 * 151),
  ]
  const context = cleanup.filter((s) => s.id !== site.id && distance(site.pos, s.pos) <= 1)
  const lines = water.map.features
    .map((f) => {
      const poly = f.geometry.type === 'Polygon'
      const ink = f.properties.kind === 'Wetland' ? '#68a68a' : '#478aa1'
      const coords = path(f.geometry, project, poly)
      return `<path d="${coords}" stroke="${ink}" stroke-width="${poly ? 0.8 : 2.7}" fill-rule="evenodd" fill="${poly ? ink : 'none'}" fill-opacity=".6" stroke-linejoin="round"/>`
    })
    .join('')
  const content = `<defs><clipPath id="vicinity"><circle cx="260" cy="185" r="151"/></clipPath></defs>
    <circle cx="260" cy="185" r="151" fill="#f9f6ea"/>
    <g clip-path="url(#vicinity)">${lines}
    ${context.map((s) => point(project(s.pos), 3.6, '#55675d')).join('')}</g>
    <g fill="none" stroke="#467162"><circle cx="260" cy="185" r="151"/>
    <circle cx="260" cy="185" r="75.5" stroke-dasharray="2 4"/></g>
    ${point([260, 185], 12, '#b94f3029', '#b94f30') + point([260, 185], 6, '#b94f30')}
    <g font-size="12" fill="#214f46" text-anchor="middle" stroke="#f9f6ea" stroke-width="4" paint-order="stroke">
    <text x="260" y="113">500 m</text><text x="260" y="38">1 km</text></g>`
  return {
    art: svg(
      'One kilometer around ' + site.name + ' with other mapped cleanup records and CARI features',
      content,
    ),
    count: context.length,
  }
}

export function chart(region, metric, label, unit) {
  const x = (y) => 45 + (y - 2016) * 31,
    values = [],
    observed = [],
    future = []
  for (let year = 2016; year <= 2025; year++) {
    const v = region.observed[year]?.[metric]
    if (v != null) {
      observed.push([year, v])
      values.push(v)
    }
  }
  for (let year = 2026; year <= 2031; year++) {
    const v = region.forecast[metric]?.[year]
    if (v) {
      future.push([year, ...v])
      values.push(...v)
    }
  }
  const high = Math.ceil(Math.max(...values, 1) / 4) * 4
  const y = (value) => Math.round(168 - (140 * value) / high)
  const coord = (r, i = 1) => x(r[0]) + ',' + y(r[i])
  const line = (rows) => rows.map((r, i) => (rows[i - 1]?.[0] === r[0] - 1 ? 'L' : 'M') + coord(r)).join('')
  const shade = (i, j, alpha) =>
    future.length
      ? `<polygon points="${[...future.map((r) => coord(r, i)), ...future.toReversed().map((r) => coord(r, j))].join(' ')}" fill="#c36a38" fill-opacity="${alpha}"/>`
      : ''
  const connector = observed.at(-1)?.[0] === 2025 && future.length ? [observed.at(-1), ...future] : future
  return `<svg role="img" class="trend" viewBox="0 0 530 210" aria-label="${esc(label)}, ${esc(unit)}, by year. Exact observations follow in the table.">
    ${[0, high / 2, high]
      .map(
        (t) => `<text x="30" y="${y(t) + 4}" text-anchor="end">${t}</text>
      <path d="M40 ${y(t)} H520" stroke="#d4dfd9"/>`,
      )
      .join('')}
    ${[2016, 2019, 2022, 2025, 2028, 2031].map((t) => `<text x="${x(t)}" y="194" text-anchor="middle">${t}</text>`).join('')}
    <path stroke="#9b8f7f" stroke-dasharray="3 4" d="M339.5 17V169"/>
    ${shade(4, 5, 0.12)}${shade(2, 3, 0.22)}
    <path d="${line(observed)}" fill="none" stroke="#146858" stroke-width="2.7" stroke-linejoin="round"/>
    ${observed.map((r) => point([x(r[0]), y(r[1])], 3.7, '#155f52')).join('')}
    ${future.length ? `<path d="${line(connector)}" fill="none" stroke="#ad4c24" stroke-width="2.5" stroke-dasharray="5 4"/>` : ''}
    </svg>`
}
