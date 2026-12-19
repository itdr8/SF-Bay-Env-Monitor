// Editorial HTML and sitemap share a single route registry. No client script is
// required to read a report, interpret missing observations or follow sources.
import { readFileSync } from 'node:fs'
import { esc, fmt, regionalPlate, neighborhoodPlate, chart } from './plates.mjs'
import { countyPath, matchedChange } from '../src/data.ts'
import { siteId, groupFor, mediaLabel, profileLink, sourceLink, title, useLabel } from '../src/siteData.ts'
import { approximate, cellPath, localWaters, waterName, waterYear } from '../src/waters.ts'

const home = 'https://sfbay.fanj.net'
const source = 'https://github.com/itdr8/SF-Bay-Env-Monitor'
const analyticsSwitch = '<button type="button" data-privacy-settings>Web analytics <b></b></button>'
const read = (name) => JSON.parse(readFileSync('public/' + name + '.json', 'utf8'))
const d = {
  atlas: read('data/atlas'),
  air: read('data/air'),
  waters: [...read('data/ceden'), ...read('data/cruise')],
}
const regions = d.atlas.regions
const counties = Object.keys(regions)
  .filter((c) => c !== 'bay')
  .sort((a, b) => regions[a].name.localeCompare(regions[b].name, 'en'))
const cleanup = read('data/cleanup')
const waste = read('data/hazard')
const active = cleanup.filter((s) => groupFor(s) === 'Active')
const tracts = read('data/tracts').features.map((f) => f.properties)
const manifest = read('data/data_manifest')
const cases = read('evidence/cases').map((row) => {
  const site = cleanup.find((s) => siteId(s) === row.id)
  if (!site || !manifest.casePages[row.id]) throw Error('Unmatched case ' + row.id)
  return { ...row, site, href: manifest.casePages[row.id] }
})
const plate = regionalPlate(read('data/counties'), active)
const years = Array.from({ length: 10 }, (_, i) => 2016 + i)
const county = (c) => regions[c].name
const report = (c) => countyPath(county(c))
const number = (n) => fmt(n, 0)
const units = { pm: 'µg/m³', peak: 'µg/m³', no2: 'ppb', ozone: 'ppb', temp: '°C', do: 'mg/L' }
const anchor = (url, text, cls = '') =>
  `<a href="${esc(url)}"${cls ? ' class="' + cls + '"' : ''}>${esc(text)}</a>`
const action = (url, text) => anchor(url, text, 'action')
const jump = (url, text) => anchor(url, text, 'jump')
const count = (n, unit = 'station') => number(n) + ' ' + unit + (n === 1 ? '' : 's')
const stat = (name, value, fine) =>
  `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd><dd>${esc(fine)}</dd></div>`
const day = (date) => {
  if (date === 'Year 1') return 'Year 1 list'
  return new Date(date + (date.length === 7 ? '-01' : '') + 'T00:00:00Z').toLocaleDateString('en-US', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    ...(date.length === 7 ? {} : { day: 'numeric' }),
  })
}
const route = (c, p = 'air') => '/' + '#county=' + c + '&layer=' + p
const fileRoute = (c) => '/#sites' + (c ? '&county=' + c : '')
const activeRoute = (c) => fileRoute(c) + '&status=active'
const ref = (url, label) =>
  `<a href="${esc(url)}" rel="noreferrer">${esc(label)} <span aria-hidden="true">↗</span></a>`

function page({
  path,
  heading,
  title: pageTitle,
  description,
  eyebrow,
  lede,
  visual,
  buttons,
  stats,
  body,
  trail = [],
}) {
  const canonical = home + path
  const image = home + '/social/' + path.slice(1, -1).replaceAll('/', '-') + '.png'
  const alt = esc(heading + ' · Bay Area Atlas')
  const fullTitle = pageTitle + ' | Bay Area Atlas'
  const crumbs = [['Bay Area Atlas', '/'], ...trail, [heading, path]]
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': canonical + '#page',
        url: canonical,
        name: pageTitle,
        description,
        inLanguage: 'en',
        isPartOf: { '@id': home + '/#website' },
        breadcrumb: { '@id': canonical + '#breadcrumbs' },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': canonical + '#breadcrumbs',
        itemListElement: crumbs.map(([name, href], i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name,
          item: home + href,
        })),
      },
    ],
  }
  const navigation = [
    ['/counties/', 'County reports'],
    ['/cleanup-sites/', 'Cleanup sites'],
    ['/methodology/', 'Methodology'],
  ]
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<link rel="icon" href="/mark.svg">
<meta name="theme-color" content="#faf9f3">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Bay Area Atlas">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(pageTitle)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${alt}">
<link rel="stylesheet" href="/reports.css">
<link rel="stylesheet" href="/atlas-privacy.css">
<script defer src="/atlas-privacy.js"></script>
<script type="application/ld+json">${JSON.stringify(graph).replaceAll('<', '\\u003c')}</script>
</head><body>
<a class="skip" href="#content">Skip to content</a>
<header><div class="wrap"><a class="brand" href="/"><img src="/mark.svg" width="35" height="35" alt="">Bay Area <em>Atlas</em></a>
<nav aria-label="Guides">${navigation.map(([url, text]) => `<a href="${url}"${path === url ? ' aria-current="page"' : path.startsWith(url) || trail[0]?.[1] === url ? ' class="current"' : ''}>${text}</a>`).join('')}</nav>
${action('/', 'Open map')}</div></header>
<main class="wrap" id="content">
<nav class="crumb" aria-label="Breadcrumb">${crumbs.map(([name, url], i) => (i === crumbs.length - 1 ? `<span aria-current="page">${esc(name)}</span>` : anchor(url, name))).join('<i aria-hidden="true">/</i>')}</nav>
<section class="opening">
<div><div class="kicker">${esc(eyebrow)}</div><h1>${esc(heading)}</h1>
<p class="lede">${esc(lede)}</p>
<div class="buttons">${buttons}</div></div>
${visual}</section>
${stats ? `<dl class="stats">${stats}</dl>` : ''}
${body}
</main>
<footer><div class="wrap"><a class="brand" href="/"><img src="/mark.svg" width="31" height="31" alt="">Bay Area <em>Atlas</em></a>
<div>${anchor('/counties/', 'County reports')}${anchor('/cleanup-sites/', 'Cleanup sites')}${anchor('/methodology/', 'Methodology')}${anchor('/methodology/#privacy', 'Privacy')}${analyticsSwitch}${ref(source, 'Source code')}</div>
<p>Independent public-data atlas · San Francisco Bay Area, California. Map distances are approximate. Individual exposure cannot be determined from these records.</p></div></footer>
</body></html>`
}
const figure = (svg, caption) => `<figure class="plate">${svg}<figcaption>${caption}</figcaption></figure>`
const countynav = (
  selected,
) => `<section class="chapter related"><div class="kicker">Across the Bay</div><h2>County reports</h2>
  <div class="columns">${counties
    .filter((c) => c !== selected)
    .map((c) => jump(report(c), county(c)))
    .join('')}</div></section>`
const studies = (rows) =>
  `<div class="records">${rows
    .map(
      (r) => `<a href="${r.href}">
  <small>${esc(title(r.site.city))} · ${county(r.site.c)}</small>
  <strong>${esc(r.name)}</strong>
  <span>${esc(r.question)}</span>
  <b>${esc(r.site.status)} <i aria-hidden="true">↗</i></b></a>`,
    )
    .join('')}</div>`
const countyTable = () => `<table class="comparison">
  <caption>2025 observation network and December 2026 cleanup snapshot</caption>
  <thead><tr><th scope="col">County</th><th scope="col">PM<sub>2.5</sub><small>µg/m³</small></th>
  <th scope="col">Oxygen<small>mg/L</small></th><th scope="col">Active<small>records</small></th></tr></thead>
  <tbody>${counties
    .map((c) => {
      const r = regions[c]
      return `<tr><th scope="row">${anchor(report(c), r.name)}</th><td>${fmt(r.observed[2025].pm)}</td>
    <td>${fmt(r.observed[2025].do)}</td><td>${jump(activeRoute(c), number(r.land.active))}</td></tr>`
    })
    .join('')}</tbody></table>
  <p class="aside">A dash marks a missing observation. Active counts include mapped DTSC cleanup projects only. They do not measure how much pollution is present.</p>`

function comparison() {
  const bay = regions.bay.observed[2025]
  return page({
    path: '/counties/',
    heading: 'County reports',
    title: 'Bay Area County Reports on Air, Water & Cleanup Sites',
    description:
      'Compare all nine San Francisco Bay Area counties using EPA air monitors, CEDEN and USGS water samples, and DTSC cleanup records. See local coverage and gaps.',
    eyebrow: 'Regional guide · Nine counties',
    lede: 'How does the Bay Area look from each county? Compare a decade of observations, check where sampling falls short and read the public records behind individual cleanup projects.',
    visual: figure(plate(), 'San Francisco Bay Area · Nine counties'),
    buttons: action('#compare', 'Compare counties') + jump('/cleanup-sites/', 'Read the cleanup guide'),
    stats:
      stat('Air monitors', bay.pmN, '2025 · eligible for PM₂.₅') +
      stat('Water stations', bay.doN, '2025 · dissolved oxygen') +
      stat('Active cleanups', active.length, 'DTSC · December 2026'),
    body: `<section id="compare" class="chapter split"><div><div class="kicker">Side by side</div><h2>One region, different coverage</h2>
    <p>Choose a county for its local chart, station counts and case studies. Select a number in the Active column to open the matching cleanup records on the map.</p>
    <p>Napa’s air record ends in May 2021 in this extract. San Mateo has no eligible PM₂.₅ result for 2023. Both gaps remain visible in the reports.</p>
    ${jump('/methodology/#coverage', 'How the stations are counted')}</div><div>${countyTable()}</div></section>
    <section class="chapter"><div class="kicker">From the register</div><h2>Three local files</h2>
    ${studies(cases.slice(0, 3))}</section>`,
  })
}
const inventory = (sites, key) => {
  const result = new Map()
  for (const s of sites)
    for (const field of new Set(s[key] || [])) result.set(field, (result.get(field) || 0) + 1)
  return [...result].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'))
}
const rank = (rows, display = (x) => x) =>
  `<ul class="ranks">${rows
    .slice(0, 4)
    .map(([k, n]) => `<li>${esc(display(k))}<b>${number(n)}</b></li>`)
    .join('')}</ul>`

function directory() {
  const labels = inventory(active, 'confirmed')
  return page({
    path: '/cleanup-sites/',
    heading: 'Bay Area cleanup sites',
    title: 'Bay Area Cleanup Sites & DTSC EnviroStor Records',
    description: `Find ${number(cleanup.length)} mapped DTSC cleanup records across the Bay Area. Read official documents, check active and certified cases and explore nearby streams and wetlands.`,
    eyebrow: 'California DTSC · December 2026',
    lede: 'A map pin marks a public record. Start with the project number to see which chemicals the state lists, what a work plan covers and which questions remain open.',
    visual: figure(
      plate(undefined, true),
      `<i class="dot"></i> Active DTSC cleanup records · Overlapping points may coincide`,
    ),
    buttons: action(fileRoute(), 'Search site files') + jump('#cases', 'Read case studies'),
    stats:
      stat('Cleanup records', number(cleanup.length), 'All mapped statuses') +
      stat('Active', number(active.length), 'Exact DTSC status') +
      stat('Certified', number(regions.bay.land.certified), 'Includes ongoing maintenance'),
    body: `<section class="chapter split"><div><div class="kicker">Reading the record</div><h2>What does “Active” mean?</h2>
      <p>DTSC assigns a status to each project. An active listing can cover an investigation or a cleanup. A certified site may still have monitoring or land-use restrictions. Look at the full status and the date it was recorded.</p>
      <p>The map also includes ${number(waste.length)} hazardous-waste facility records, including closed facilities. A permit does not establish that a release occurred. One property can have more than one record.</p>
      ${jump('/methodology/#cleanup', 'How the inventory was filtered')}</div>
      <div><h3>Frequent confirmed concerns</h3>
      ${rank(labels)}<p class="aside">Number of active records listing each substance. One record can list several concerns. Concentrations and exposure cannot be inferred from these counts.</p></div></section>
      <section class="chapter" id="cases"><div class="kicker">Selected files · ${number(cases.length)} records</div><h2>Inside the public documents</h2>
      <p class="measure">Each case links an EnviroStor number to a specific document. This editorial selection covers all nine counties and carries no ranking of severity.</p>
      ${studies(cases)}</section>
      <section class="chapter split"><div><div class="kicker">Local directories</div><h2>Search by county</h2>
      <p>Open a directory, choose a status or filter by a past use, contaminant or potentially affected medium. Searching a site ID will take you to its exact record.</p>
      ${jump('/counties/', 'Compare county reports')}</div><div class="county-links">${counties.map((c) => jump(activeRoute(c), county(c) + ' · ' + regions[c].land.active + ' active')).join('')}</div></section>`,
  })
}

const observations = {
  '001':
    'Oakland accounts for half the county’s mapped active cleanup files. The West Oakland station and Tilden Way in Alameda show how two transportation projects address soil in different ways.',
  '013':
    'Richmond has the most active records in the county. Near the shoreline, a groundwater work notice connects a former chemical plant with a neighboring university field station.',
  '041':
    'One air monitor qualified for the county’s 2025 fine-particle figure. In the land inventory, the Oak Hill filing shows how a work plan can fill gaps in a register entry.',
  '055':
    'Air observations stop in May 2021 in this extract. The water series continues through 2025, with a gap in 2020. A former gas plant by the Napa River gives a closer view of local cleanup work.',
  '075':
    'A former naval station and a Shafter Avenue laundry carry the same active status. The records apply to very different areas, from an entire former base to a single business address.',
  '081':
    'The largest annual fine-particle mean and the largest daily peak fall in different years. Along the bay in Redwood City, the Harbor View plan describes how a soil cover would work.',
  '085':
    'Three monitors contribute to the county’s 2025 fine-particle mean. The cleanup files take a closer look at a San Jose dry cleaner, a redevelopment and a proposed school in Mountain View.',
  '095':
    'Vallejo holds nearly half of Solano’s active records. Compare the former gas plant with a parcel on Mare Island, where the state pairs certification with continued maintenance.',
  '097':
    'The water monitoring network ranges from one to more than fifty stations depending on the year. In Sebastopol, a work plan on Gravenstein Highway describes where soil would be dug out and covered.',
}
function trend(r, key, label) {
  const forecast = r.forecast[key]?.[2031]
  return `<figure class="plot"><figcaption>${esc(label)} <span>${units[key]}</span></figcaption>
    ${chart(r, key, label, units[key])}
    <div class="key"><span>Observed</span>${forecast ? '<span>Scenario</span><span>80% / 95% intervals</span>' : ''}</div>
    ${forecast ? `<p>2031 baseline <strong>${fmt(forecast[0])} ${units[key]}</strong> · 80% interval ${fmt(forecast[1])}–${fmt(forecast[2])} · 95% interval ${fmt(forecast[3])}–${fmt(forecast[4])}</p>` : ''}</figure>`
}

function seriesTable(r) {
  return `<table class="series"><caption>Observed yearly values and eligible station counts</caption>
  <thead><tr><th scope="col">Year</th><th scope="col">PM₂.₅<small>µg/m³</small></th>
  <th scope="col">NO₂<small>ppb</small></th><th scope="col">Ozone<small>ppb</small></th>
  <th scope="col">Oxygen<small>mg/L</small></th><th scope="col">Temp.<small>°C</small></th></tr></thead>
  <tbody>${years
    .map(
      (y) =>
        `<tr><th scope="row">${y}</th>${['pm', 'no2', 'ozone', 'do', 'temp']
          .map((m) => {
            const row = r.observed[y]
            return `<td>${fmt(row[m])}${row[m] != null ? `<small aria-label="${count(row[m + 'N'])}">n=${row[m + 'N']}</small>` : ''}</td>`
          })
          .join('')}</tr>`,
    )
    .join('')}</tbody></table>`
}
function countyPage(c) {
  const r = regions[c],
    name = r.name,
    now = r.observed[2025]
  const n = String(counties.indexOf(c) + 1).padStart(2, '0')
  const sites = cleanup.filter((s) => s.c === c)
  const open = active.filter((s) => s.c === c)
  const scored = tracts.filter((t) => t.c === c && t.pct != null).length
  const gaps = (key) => years.filter((y) => r.observed[y][key] == null)
  const oxyN = years.map((y) => r.observed[y].doN).filter(Boolean)
  const maxYear = (key) =>
    years.reduce((a, b) => ((r.observed[a][key] ?? -1) >= (r.observed[b][key] ?? -1) ? a : b))
  const peak = maxYear('peak'),
    pm = maxYear('pm')
  const pair = matchedChange(d, c, 2025, 'pm')
  const pct = pair?.pct
  const matched = pair
    ? `Using ${count(pair.count)} common to both years, the mean went from ${fmt(pair.base, 2)} µg/m³ in 2016 to ${fmt(pair.now, 2)} in 2025${pct === 0 ? ' (little change)' : ', ' + Math.abs(pct) + '% ' + (pct < 0 ? 'lower' : 'higher')}.`
    : 'The extract lacks eligible stations in both endpoint years for a matched comparison.'
  const fileRows = cases.filter((row) => row.site.c === c)
  const pmMissing = gaps('pm')
  return page({
    path: report(c),
    heading: name + ' County',
    title: name + ' County Air Quality, Water & Cleanup Sites',
    description: `Explore ${name} County air and water trends from 2016 to 2025, ${open.length} mapped active cleanup records, and scenarios through 2031. See local gaps and source documents.`,
    trail: [['County reports', '/counties/']],
    eyebrow: 'County report · ' + n + ' / 09',
    lede: observations[c],
    visual: figure(plate(c), name + ' County · San Francisco Bay Area'),
    buttons: action(route(c), 'Explore county map') + jump('#land', 'Local cleanup sites'),
    stats:
      stat(
        'PM₂.₅ · 2025',
        now.pm == null ? 'No data' : fmt(now.pm) + ' µg/m³',
        now.pm == null
          ? 'Last eligible year ' + years.filter((y) => r.observed[y].pm != null).at(-1)
          : count(now.pmN) + ' · EPA AQS',
      ) +
      stat('Active cleanup records', number(open.length), 'December 2026 · DTSC') +
      stat('Oxygen · 2025', fmt(now.do) + ' mg/L', count(now.doN) + ' · surface water'),
    body: `<section id="air" class="chapter split"><div><div class="kicker">Air quality</div><h2>Fine particles over time</h2>
      <p>The highest annual PM₂.₅ mean in this series was ${fmt(r.observed[pm].pm)} µg/m³ in ${pm}. Averaging station-level daily peaks instead gives the largest value in ${peak}, at ${fmt(r.observed[peak].peak)} µg/m³.</p>
      <p>${matched}</p>
      ${pmMissing.length ? `<p class="notice">Missing PM₂.₅ years include ${pmMissing.join(', ')}. ${c === '055' ? 'The partial 2021 record ends in May. The scenario extrapolates from only six annual values.' : 'The chart leaves a break in the line.'}</p>` : ''}
      ${jump('/methodology/#scenarios', 'How to read the bands')}</div>${trend(r, 'pm', 'Annual mean PM₂.₅')}</section>
    <section id="land" class="chapter split"><div><div class="kicker">Land &amp; cleanup</div><h2>${number(sites.length)} mapped cleanup records</h2>
      <p>${number(open.length)} have active status and ${number(r.land.certified)} have a status beginning with Certified. A separate permit layer contains ${count(waste.filter((s) => s.c === c).length, 'waste facility record')} in the county.</p>
      <p>The median CalEnviroScreen 5.0 percentile is ${fmt(r.land.pct)} out of 100 across ${number(scored)} scored tracts. This statewide comparison combines environmental and population indicators. It cannot describe personal exposure.</p>
      ${action(fileRoute(c), 'Browse ' + name + ' files')}</div>
      <div><h3>Past uses in active records</h3>${rank(inventory(open, 'uses'), useLabel)}
        <p class="aside">${count(open.filter((s) => s.uses?.length).length, 'active file')} with a named past use. One file can have multiple entries. Use alone does not identify a release.</p>
        ${jump(route(c, 'land'), 'Open tract map')}</div></section>
    <section class="chapter"><div class="kicker">Selected documents</div><h2>Inside ${esc(name)} County files</h2>
      ${studies(fileRows)}</section>
    <section id="water" class="chapter split"><div><div class="kicker">Surface water</div><h2>Dissolved oxygen</h2>
      <p>In 2025, the median station mean was ${fmt(now.do)} mg/L. Across years with data, the number of eligible stations ranged from ${Math.min(...oxyN)} to ${Math.max(...oxyN)}.${gaps('do').length ? ' No observation qualified in ' + gaps('do').join(', ') + '.' : ''}</p>
      <p>The network combines California field samples with USGS Bay surveys. Sampling season and location can change the median. The results describe sampled water bodies and cannot establish drinking water quality.</p>
      ${jump(route(c, 'water'), 'Open water map')}</div>${trend(r, 'do', 'Dissolved oxygen')}</section>
    <section class="chapter split"><div><div class="kicker">2016–2025</div><h2>Ten years of observations</h2>
      <p>Each value shows the number of stations underneath it. A dash means the extract has no eligible observation. Ozone uses daily eight-hour maxima. Water temperature is in degrees Celsius.</p>
      <p>Sources include EPA AQS, DTSC EnviroStor, OEHHA, CEDEN and USGS. Land records are snapshots. All values after 2025 in the charts are modeled scenarios.</p>
      ${jump('/methodology/', 'Methods, data and limitations')}</div><div>${seriesTable(r)}</div></section>
    ${countynav(c)}`,
  })
}

function list(items, labels = (x) => x) {
  return items?.length
    ? `<ul class="inline-list">${items.map((x) => '<li>' + esc(labels(x)) + '</li>').join('')}</ul>`
    : '<p>No named entries in this field.</p>'
}
function casePage(row) {
  const { site: s, document: doc } = row
  const info = localWaters(s.pos, read(cellPath(s.pos).slice(1, -5)))
  const { art, count: others } = neighborhoodPlate(s, info, cleanup)
  const confirmed = s.confirmed || [],
    potential = s.potential || []
  const extra = potential.filter((name) => !confirmed.includes(name))
  const shared = potential.length - extra.length
  const media = s.media || []
  const location = title(s.city) + ', ' + county(s.c) + ' County'
  const docDate = doc.posting ? 'Posted ' + day(doc.date) : day(doc.date)
  const othersInCounty = cases.filter((r) => r.site.c === s.c && r.id !== row.id)
  const related = othersInCounty.length
    ? othersInCounty
    : cases.filter((r) => r.id !== row.id && r.site.type === s.type).slice(0, 2)
  const url = '/#site=' + row.id
  const details = (values, notes) =>
    list(values) + (notes?.length ? `<p class="aside">Agency notes · ${esc(notes.join(', '))}</p>` : '')
  const matchedId = 'EnviroStor ' + row.id
  return page({
    path: row.href,
    heading: row.name,
    title: row.name + ' · ' + title(s.city) + ' Cleanup Record ' + row.id,
    description: `Read the ${esc(s.type)} record for ${row.name} in ${title(s.city)}. Check DTSC status, listed concerns, nearby water features and document sources for ID ${row.id}.`,
    trail: [['Cleanup sites', '/cleanup-sites/']],
    eyebrow: matchedId + ' · ' + s.status,
    lede: location + '. ' + row.summary,
    buttons: action(url, 'Open site on map') + jump('#document', 'Read document notes'),
    visual: figure(
      art,
      `<span><i class="dot"></i> Site</span><span><i class="dot neighbors"></i> Other cleanup files (${others})</span><span><i class="dot hydro"></i> Water</span><span><i class="dot marsh"></i> Wetlands</span>`,
    ),
    stats:
      stat('DTSC program', s.type, 'EnviroStor · ' + row.id) +
      stat('Status recorded', s.date || 'Unreported', s.status) +
      stat(
        'Source document',
        docDate,
        doc.posting ? 'California State Clearinghouse' : 'Matched by project number',
      ),
    body: `<section class="chapter split" id="document"><div><div class="kicker">Reading the filing</div>
    <h2>${esc(row.question)}</h2><p>${esc(row.interpretation)}</p>
    <p>DTSC lists the project as <strong>${esc(s.status)}</strong> in the December 15, 2026 export. The status date belongs to the registry. Check the source document for the scope of any planned work.</p></div>
    <aside class="paper"><div class="kicker">Document reference · ${esc(docDate)}</div>
    <h3>${esc(doc.title)}</h3>
    <p>Project number ${row.id} appears on page ${doc.page}.${doc.access ? ' The indexed text was reviewed. The state server declined an automated file request, so the direct PDF link may be unavailable.' : ''}</p>
    ${doc.posting ? ref(doc.posting.url, 'State filing') + '<br>' : ''}
    ${ref(doc.url + '#page=' + doc.page, 'Read the source PDF')}<br>
    ${ref(sourceLink(s), 'DTSC public record')}<br>
    ${ref(profileLink(s), 'EnviroStor case profile')}</aside></section>
    <section class="chapter split"><div><div class="kicker">Agency inventory</div><h2>What DTSC lists</h2>
      <p>Confirmed and potential concerns can overlap. The export does not report concentrations, affected boundaries or human exposure. Blank fields can reflect missing information.</p>
      <h3>Past uses</h3>${list(s.uses, useLabel)}
      <h3>Land use restriction</h3><p>${s.restricted == null ? 'Unreported.' : s.restricted ? 'Listed. Consult the recorded covenant to identify the affected area and conditions.' : 'None flagged in this export. Check the official file for any restrictions.'}</p>
    </div><div class="findings">
      <h3>Confirmed concerns · ${confirmed.length}</h3>${details(confirmed, s.confirmedNotes)}
      <h3>Potential concerns · ${potential.length}</h3>
      ${shared ? `<p>${shared === potential.length ? 'All ' + shared : shared} also appear in the confirmed list.</p>` : ''}
      ${extra.length || !potential.length ? details(extra, s.potentialNotes) : s.potentialNotes?.length ? `<p>${esc(s.potentialNotes.join(', '))}</p>` : ''}
      <h3>Potentially affected media</h3>${list(media, mediaLabel)}
      ${media.includes('SV') ? '<p class="aside">A soil vapor listing cannot confirm indoor exposure.</p>' : ''}
      </div></section>
    <section id="nearby" class="chapter split"><div><div class="kicker">Local geography · 1 km</div><h2>Streams and wetlands</h2>
      <p>The map shows a one-kilometer circle around the DTSC point. Its center represents a registry location. The actual property and investigation boundaries can be different.</p>
      <p>Distance alone cannot establish flow direction, a path from a site to a water body, or contamination of nearby water.</p>
      ${jump('/methodology/#waterways', 'How CARI distances are measured')}</div>
      <div>${
        info.nearest.length
          ? `<ul class="ranks waters">${info.nearest
              .map(
                (m) => `<li><div><strong>${esc(waterName(m))}</strong>
        <small>${esc(m.label)}${esc(waterYear(m))}</small>
        <small>${esc(m.source)} · BIOS ${m.kind === 'Stream' ? 2836 : 2835} / ${m.id}</small></div><b>${esc(approximate(m.km))}</b></li>`,
              )
              .join('')}</ul>`
          : '<h3>No mapped water feature within 1 km</h3><p>Smaller or unmapped features may still be present.</p>'
      }
        <p class="aside">Nearest feature by type, plus the nearest named channel when the closest is unnamed. Source · SFEI CARI 3.3 via EcoAtlas and CDFW BIOS. Simplified geometry, mixed mapping years.</p>
      </div></section>
    <section class="chapter"><div class="kicker">Continue exploring</div><h2>${esc(county(s.c))} County</h2>
      <div class="buttons">${action(report(s.c), 'Read county report')}${jump(fileRoute(s.c), 'Browse all local files')}</div>
      ${related.length ? '<h3>Related cases</h3>' + studies(related) : ''}</section>`,
  })
}

function methods() {
  const cari = manifest.supplements.find((s) => s.file === '/cari/index.json')
  const total = manifest.datasets.find((row) => row.file === 'cleanup.json')
  const index = (id, label, heading, content) => `<section class="chapter split" id="${id}"><div>
    <div class="kicker">${label}</div><h2>${heading}</h2></div><div>${content}</div></section>`
  return page({
    path: '/methodology/',
    heading: 'Methodology & sources',
    title: 'Bay Area Environmental Data Sources & Methodology',
    description:
      'How Bay Area Atlas counts EPA monitors, combines CEDEN and USGS samples, reads DTSC cleanup files, maps EcoAtlas water features and models scenarios to 2031.',
    eyebrow: 'Reader’s guide · Edition 2.2',
    lede: 'Track a number from a county report back to its original source. Air and water series cover 2016–2025 with gaps. Land records are snapshots. The 2026–2031 curves illustrate conditional scenarios.',
    buttons:
      action('#sources', 'Source directory') + jump('/data/data_manifest.json', 'Data manifest (JSON)'),
    visual: `<nav class="contents" aria-label="On this page">${[
      ['coverage', 'Air and monitoring coverage'],
      ['water', 'Water measurements'],
      ['cleanup', 'Cleanup and land records'],
      ['waterways', 'Streams and wetlands'],
      ['scenarios', 'Model and uncertainty'],
      ['privacy', 'Privacy and sharing'],
    ]
      .map(([id, text], i) => `<a href="#${id}"><span>0${i + 1}</span>${text}<b>↓</b></a>`)
      .join('')}</nav>`,
    body:
      index(
        'coverage',
        '01 · EPA Air Quality System',
        'Which monitors count?',
        `
      <p>For each pollutant we average valid readings at the same station on the same day, then average days. A station needs 90 measured days in a year to enter annual PM₂.₅, nitrogen dioxide or ozone means. Each eligible station in the county gets equal weight. Ozone uses the daily maximum eight-hour average.</p>
      <p>Peak PM₂.₅ and high-day rates require 270 days. A peak is the mean of individual station maxima. The rate counts days at or above 35.5 µg/m³ and scales the measured fraction to 365 days. A high reading alone cannot identify the source of particles.</p>
      <p>County charts use the stations available that year. A comparison with 2016 uses the same stations at both endpoints. Regional series average eligible counties equally, with a minimum of three counties for a displayed level and six for matched changes.</p>
      <p>Napa PM₂.₅ ends in May 2021. San Mateo lacks eligible PM₂.₅ in 2023. There is no qualifying NO₂ series in 2024–25. Gaps stay empty.</p>
      ${ref('https://aqs.epa.gov/aqsweb/documents/data_api.html', 'EPA data documentation')}`,
      ) +
      index(
        'water',
        '02 · CEDEN and USGS',
        'How is water sampled?',
        `
      <p>For each station we first average same-day samples, then days. The county number is the median of the station means. One sampled day can qualify. Site and season changes can shift the result even if individual stations have changed little.</p>
      <p>CEDEN field data exclude rejected or censored results and values outside the project’s screening ranges of 0–30 mg/L oxygen and −3 to 50 °C. Some quality flags are unknown. USGS Bay cruise profiles use the one-meter depth. USGS NWIS daily readings provide station context only and are excluded from county charts.</p>
      ${ref('https://ceden.waterboards.ca.gov/', 'California Environmental Data Exchange Network')}<br>
      ${ref('https://doi.org/10.5066/F7D21WGF', 'USGS Bay survey series')}`,
      ) +
      index(
        'cleanup',
        '03 · OEHHA and DTSC',
        'What is a site record?',
        `
      <p>CalEnviroScreen 5.0, released in July 2026, combines several data vintages. Reports show the median statewide percentile among scored census tracts. This screening measure cannot determine conditions at an address.</p>
      <p>The December 2026 cleanup extract includes ${number(cleanup.length)} mapped records. Coordinate checks excluded ${total.excluded ?? 68} records, including ${total.activeExcluded ?? 5} active ones. The separate waste inventory has ${number(waste.length)} mapped permit records. A property may appear more than once. Counts follow the county supplied by DTSC. A pin uses the boundary polygon, which can disagree with that field.</p>
      <p>Active matches the exact status. Certified includes maintenance and restricted-use subcategories. A confirmation in the export identifies a concern without supplying a concentration. A soil vapor listing does not establish entry into a building.</p>
      <p>Each selected document contains the matching eight-digit project number. Dates distinguish the posting or document from the status change. The two dry-cleaner entries rely on indexed text from the state’s evaluation list. These editorial selections cover a small part of the public archive.</p>
      ${jump('/cleanup-sites/', 'Read the guide')}<br>
      ${ref('https://oehha.ca.gov/calenviroscreen/report/calenviroscreen-50', 'CalEnviroScreen 5.0')}<br>
      ${ref('https://services3.arcgis.com/Oy2JTCD10wkoelxS/arcgis/rest/services/Envirostor_Public_Data_Export/FeatureServer', 'EnviroStor public export')}`,
      ) +
      index(
        'waterways',
        '04 · SFEI / EcoAtlas',
        'What is near a pin?',
        `
      <p>The California Aquatic Resource Inventory (CARI) 3.3 maps ${number(cari.counts.streams.published)} stream features and ${number(cari.counts.areas.published)} wetland or open-water features in the regional tiles, including edge buffers. A creek may contain many segments. Counts refer to source records.</p>
      <p>Within one kilometer, the browser measures the shortest great-circle distance to a mapped line or area boundary. A pin inside a polygon gets zero distance. The card shows the nearest by type and the nearest named channel when the closest has no name. The layer draws features touching the search circle. Features may continue beyond it.</p>
      <p>Distances are rounded to 25 m. Actual mapping error may be larger. “Est.” refers to the estimated source year. When only a publication date is available, it is labeled separately. Simplification can obscure small channels, and mapped streams can be dry.</p>
      <p>Very small features that collapsed during simplification were requested again at higher precision. The extract excludes ${number(Object.values(cari.counts).reduce((n, entry) => n + entry.empty + entry.degenerate, 0))} empty or unusable geometries and classes the source marks as hidden. These data cannot establish chemical transport, downstream direction, exposure or current water quality.</p>
      <p>San Francisco Estuary Institute (SFEI), 2026. California Aquatic Resource Inventory, version 3.3. Accessed December 19, 2026 via CDFW BIOS, layers 2835 and 2836. This regional data derivative is available under GPL version 3 or later, without warranty.</p>
      ${ref('https://apps.wildlife.ca.gov/bios6/', 'CDFW BIOS')} · ${ref('https://www.sfei.org/projects/california-aquatic-resource-inventory-cari', 'SFEI inventory')}<br>
      ${anchor('/cari/NOTICE.txt', 'Attribution & changes')} · ${anchor('/cari/COPYING.txt', 'License')} · ${anchor('/cari/index.json', 'Query log and checksums')}`,
      ) +
      index(
        'scenarios',
        '05 · 2026–2031',
        'How far can a trend go?',
        `
      <p>The model requires at least six eligible years. It fits a median pairwise slope (Theil–Sen) and discounts each future annual step by another factor of 0.72. For peaks and high-day rates it weights the historical mean at 75% and the damped trend at 25%.</p>
      <p>Solid lines show observations. Dashed lines show the scenario. Shading gives 80% and 95% predictive intervals from 1,000 seeded resamples of annual residuals or episodic observations. The small sample cannot capture every extreme. These ranges omit future network changes and structural shifts.</p>
      <p>The policy controls apply illustrative assumptions. At full strength in 2031, mobility reduces modeled NO₂ by 25% and PM₂.₅ by 7%. Smoke resilience reduces peaks by 20%, high-day rates by 30% and PM₂.₅ by 6%. Remediation adds 0.35 mg/L to dissolved oxygen and lowers the assumed active count by 25%.</p>
      <p>Effects ramp linearly from 2025, or 2026 for cleanup counts. These choices are sensitivity tests. They cannot establish the effect of a real policy. The inventory path has no statistical interval.</p>
      ${ref(source + '/blob/main/scripts/model_forecast.py', 'View the model')}`,
      ) +
      index(
        'privacy',
        '06 · Finding a place',
        'What leaves the browser?',
        `
      <p>Distance and boundary calculations run in the browser. The map requests basemap and terrain tiles from external providers. Satellite mode requests NASA imagery. Map requests can reveal the general area being viewed. A water lookup requests a 0.1-degree grid cell from this site.</p>
      <p>Only after confirmation is an online lookup sent through the site’s search service to OpenStreetMap Nominatim. Choose a map point or a built-in place to avoid sending a search.</p>
      <p>Spot links contain coordinates in the fragment after the # character. Anyone receiving the link can read them. The public directory and sitemap contain no visitor pins, searches or shared locations.</p>
      <h3>Optional analytics</h3>
      <p>Cloudflare hosts the atlas. Serving requests produces network statistics such as request counts and bandwidth even when you decline browser analytics. Cloudflare receives connection details such as your IP address to serve the site.</p>
      <p>Cloudflare Web Analytics measures public page views and load times without tracking cookies. Cloudflare estimates the connection’s country from its IP address. Our server returns only the analytics setting to this page. It does not ask for your device location. VPNs may change this estimate.</p>
      <p>Analytics defaults on for US connections and off everywhere else, including unknown locations. Use the Analytics switch on the map or Web analytics in a report footer to change this. Global Privacy Control and Do Not Track keep it off. If the privacy check fails, we skip measurement.</p>
      <p>Measurements can include the public page path, referring site, browser, device, approximate region and page performance. We exclude searches, map pins, coordinates and map interactions. Pages opened with query strings or fragments, including shared spots, skip analytics. Changes to the switch still apply to other public pages.</p>
      <p>Only an explicit choice is saved in this browser, along with its expiry day. After 180 days or if you clear site data, the regional default applies again. If we cannot read your preferences, analytics defaults off. When storage is blocked, a choice lasts for this page only. Switching off stops future reports and cannot recall those already sent.</p>
      <p>${analyticsSwitch} <span data-privacy-status role="status"></span></p>
      <p>${ref('https://developers.cloudflare.com/web-analytics/data-metrics/data-origin-and-collection/', 'Cloudflare data collection')}</p>`,
      ) +
      `<section class="chapter" id="sources"><div class="kicker">Data library</div><h2>Source directory</h2>
      <p class="measure">The manifest lists request URLs, retrieval times, record counts and coverage notes. The CARI index holds the full water-feature request log.</p>
      <div class="library">${[...manifest.datasets, ...manifest.supplements]
        .map(
          (s) => `<article><h3>${esc(s.source)}</h3>
        <p>${esc(s.version)} · ${number(s.records)} records</p>
        ${anchor(s.file.startsWith('/') ? s.file : '/data/' + s.file, s.file.split('/').at(-1))}</article>`,
        )
        .join('')}</div>
      <div class="buttons">${action('/data/data_manifest.json', 'Open manifest') + jump(source + '/blob/main/METHODOLOGY.md', 'Technical notes')}</div></section>`,
  })
}
export function reports() {
  const pages = new Map()
  const add = (path, html) => {
    if (pages.has(path) || !html.includes('rel="canonical" href="' + home + path + '"'))
      throw Error('Route mismatch ' + path)
    pages.set(path, html)
  }
  add('/counties/', comparison())
  add('/cleanup-sites/', directory())
  add('/methodology/', methods())
  for (const c of counties) add(report(c), countyPage(c))
  for (const row of cases) add(row.href, casePage(row))
  pages.set(
    '/sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/', ...pages.keys()].map((path) => '  <url><loc>' + home + path + '</loc></url>').join('\n')}
</urlset>
`,
  )
  return pages
}
