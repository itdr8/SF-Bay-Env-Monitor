import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { get, matchedChange, modelSupport, stationReading } from './src/data.ts'
const read = (name) => JSON.parse(readFileSync(new URL('./public/data/' + name + '.json', import.meta.url)))
const d = { air: read('air'), atlas: read('atlas'), waters: [...read('ceden'), ...read('cruise')] }
test('matched endpoints and sparse regional series', () => {
  const change = matchedChange(d, 'bay', 2025, 'pm')
  assert.equal(change.pct, -15)
  assert.equal(change.count, 14)
  assert.equal(change.counties, 8)
  assert.equal(get(d, 'bay', 2025, 'ozone'), undefined)
  assert.equal(matchedChange(d, 'bay', 2025, 'ozone'), undefined)
  assert.equal(matchedChange(d, '095', 2025, 'ozone').pct, -6)
  assert.equal(matchedChange(d, 'bay', 2031, 'pm'), undefined)
  assert.match(modelSupport(d, '055', 'pm'), /6 of 10 years · last 2021/)
  assert.match(modelSupport(d, 'bay', 'no2'), /last 2023/)
})
test('eligible stations match every county model input', () => {
  for (const [code, region] of Object.entries(d.atlas.regions)) {
    if (code === 'bay') continue
    for (const [year, row] of Object.entries(region.observed)) {
      for (const key of ['pm', 'peak', 'high', 'ozone', 'no2', 'temp', 'do']) {
        const group = ['do', 'temp'].includes(key) ? d.waters : d.air
        const n = group.filter((s) => s.c === code && stationReading(s.years[year], key) != null).length
        assert.equal(n, row[key + 'N'] ?? 0, [code, year, key].join('/'))
      }
    }
  }
})

import {
  defaults,
  filterSites,
  groupFor,
  indexSites,
  siteById,
  siteId,
  profileLink,
  sourceLink,
  radii,
} from './src/siteData.ts'
import { county } from './src/data.ts'
const sites = [...read('cleanup'), ...read('hazard').map((s) => ({ ...s, haz: true }))]
const rows = indexSites(sites)
const find = (criteria, entries = rows) => filterSites(entries, { ...defaults, ...criteria })
const saving = siteById(sites, '60003267'),
  pce = 'Tetrachloroethylene (PCE)'
test('DTSC IDs, official links and all 3,151 directory records round-trip without collisions', () => {
  assert.equal(new Set(sites.map(siteId)).size, 3151)
  for (const s of sites) {
    assert.equal(siteById(sites, siteId(s)), s)
    const u = new URL(sourceLink(s))
    assert.equal(u.hostname, 'services3.arcgis.com')
    assert.equal(u.searchParams.get('where'), (s.haz ? 'epa_id' : 'envirostor_id') + "='" + s.id + "'")
    assert.ok(!u.searchParams.get('outFields').includes('supervisor'))
  }
  const richmond = siteById(sites, '07280002')
  assert.equal(richmond.id, '7280002')
  assert.equal(find({ text: '7280002' }).hits[0].site, richmond)
  assert.ok(profileLink(richmond).endsWith('global_id=07280002'))
  assert.equal(siteById(sites, '00000000'), undefined)
  assert.deepEqual(find({}).counts, { All: 3151, Active: 365, Certified: 428, Waste: 238, Other: 2120 })
})
test('confirmed, potential and unspecified fields remain distinct', () => {
  assert.deepEqual(saving.media, ['SV'])
  assert.deepEqual(saving.uses, ['DRY CLEANING'])
  assert.equal(saving.restricted, false)
  assert.equal(saving.confirmed.length, 7)
  assert.deepEqual(new Set(saving.confirmed), new Set(saving.potential))
  const active = sites.filter((s) => groupFor(s) === 'Active')
  assert.equal(active.filter((s) => s.confirmed.length).length, 295)
  assert.equal(active.filter((s) => s.potential.length).length, 285)
  assert.equal(
    active.filter((s) => !s.confirmed.length && s.confirmedNotes?.includes('Under Investigation')).length,
    5,
  )
  assert.ok(sites.some((s) => s.confirmed?.includes('1,2-Dichloroethylene (cis)')))
  assert.ok(sites.some((s) => s.confirmed?.includes('Lead, Organic (tetraethyl lead)')))
  for (const s of sites.filter((s) => !s.haz)) {
    for (const value of [...s.confirmed, ...s.potential]) {
      assert.ok(!['Copp', 'Under Investigation', 'No Contaminants found'].includes(value))
      assert.ok(!/^[0-9,]+$/.test(value))
    }
  }
})
test('directory filters intersect and do not double-count overlapping lists', () => {
  const dry = find({ use: 'DRY CLEANING', group: 'Active' })
  assert.equal(dry.hits.length, 95)
  assert.equal(dry.counts.All, 181)
  assert.equal(find({ group: 'Active', media: 'SV' }).hits.length, 175)
  assert.equal(find({ group: 'Active', restricted: true }).hits.length, 84)
  assert.equal(
    find({ text: 'saving cleaners', area: '085', use: 'DRY CLEANING', contaminant: pce, media: 'SV' })
      .hits[0].site,
    saving,
  )
  assert.equal(find({ text: '60003267', area: '075' }).hits.length, 0)
  assert.equal(find({ group: 'Waste', contaminant: pce }).hits.length, 0)
  assert.equal(find({ group: 'Active', contaminant: pce }).hits.length, 176)
  assert.equal(find({ group: 'Active', contaminant: pce, evidence: 'potential' }).hits.length, 169)
  assert.equal(find({ group: 'Active', contaminant: pce, evidence: 'either' }).hits.length, 176)
  assert.equal(find({ text: 'CAT000613943' }).hits[0].site.haz, true)
})
test('nearby uses straight-line distance. Coordinate exceptions remain visible', () => {
  const nearby = indexSites(sites, saving)
  assert.deepEqual(
    radii.map((radius) => find({ radius }, nearby).hits.length),
    [2, 5, 32, 95],
  )
  for (const radius of radii) {
    const { hits } = find({ radius }, nearby)
    assert.equal(hits[0].km, 0)
    assert.ok(hits.every(({ km }, i) => km <= radius && (!i || km >= hits[i - 1].km)))
  }
  const d = { jurisdiction: read('jurisdiction') }
  assert.equal(county(d, saving.pos), saving.c)
  assert.equal(county(d, siteById(sites, '07990015').pos), undefined)
})
