import { readFileSync } from 'node:fs'
import { bbox, booleanPointInPolygon } from '@turf/turf'
const counties = JSON.parse(
  readFileSync(new URL('./public/data/jurisdiction.json', import.meta.url)),
).features
for (const f of counties) f.bbox = bbox(f)
const assignments = new Map()
const result = JSON.parse(readFileSync(0)).map((pos) => {
  const key = pos.join(',')
  if (!assignments.has(key))
    assignments.set(key, counties.find((f) => booleanPointInPolygon(pos, f))?.properties.c ?? null)
  return assignments.get(key)
})
process.stdout.write(JSON.stringify(result))
