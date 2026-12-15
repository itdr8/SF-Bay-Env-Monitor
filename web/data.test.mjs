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
