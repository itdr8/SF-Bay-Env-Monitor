import type { Site, Pin } from './data'
import { distance } from '@turf/turf'

export const radii = [0.5, 1, 3, 5] as const
export const kinds = ['All', 'Active', 'Certified', 'Waste', 'Other'] as const
export type Group = (typeof kinds)[number]
export type Evidence = 'confirmed' | 'potential' | 'either'
export type Criteria = {
  text: string
  area: string
  group: Group
  use: string
  contaminant: string
  evidence: Evidence
  media: string
  restricted: boolean
  radius: number
}
export type Entry = { site: Site; km?: number }
export const defaults: Criteria = {
  text: '',
  area: 'bay',
  group: 'All',
  use: '',
  contaminant: '',
  evidence: 'confirmed',
  media: '',
  restricted: false,
  radius: 5,
}
export const mediaLabels: Record<string, string> = {
  SOIL: 'Soil',
  SV: 'Soil vapor',
  IA: 'Indoor air',
  SURFW: 'Surface water',
  SED: 'Sediment',
  AQUI: 'Aquifer',
  WELL: 'Well',
  OTH: 'Other',
  NMA: 'NMA · agency code',
  UE: 'UE · agency code',
  CSS: 'CSS · agency code',
}
export const useLabels: Record<string, string> = {
  'DRY CLEANING': 'Dry cleaning',
  'RETAIL - SERVICE STATION': 'Service station',
  'UNDERGROUND STORAGE TANKS': 'Underground storage tanks',
}
export const useLabel = (use: string) => useLabels[use] ?? title(use)
export const mediaLabel = (code: string) => mediaLabels[code] ?? code + ' · agency code'
export function title(s: string) {
  if (s !== s.toUpperCase()) return s
  return s
    .toLowerCase()
    .replace(/\b[a-z][a-z0-9]*/g, (w) =>
      /^(ca|usa|sf|llc|pge|ibm|uc|ii|iii|iv|us|dtsc|pg|epa|nasa|ac|pcb|ge|mgp|nw|ne|sw|se)$/.test(w)
        ? w.toUpperCase()
        : w[0].toUpperCase() + w.slice(1),
    )
}
export const siteId = (s: Site) => (s.haz ? s.id : s.id.padStart(8, '0'))
export const siteById = (sites: Site[], id: string) => sites.find((s) => s.id === id || siteId(s) === id)
export function groupFor(s: Site): Exclude<Group, 'All'> {
  return s.haz
    ? 'Waste'
    : s.status === 'Active'
      ? 'Active'
      : s.status.startsWith('Certified')
        ? 'Certified'
        : 'Other'
}
export const colors = { Active: '#ad4c30', Certified: '#146353', Other: '#52697e', Waste: '#76558d' }
export const sourceLink = (s: Site) => {
  const id = s.haz ? 'epa_id' : 'envirostor_id'
  const fields = s.haz
    ? 'facility_name,facility_type,facility_status,permit_effective_date,permit_expiration_date'
    : 'project_name,site_type,status,status_date,past_uses,confirmed_coc,potential_coc,potential_media_affected,restricted_use'
  return (
    'https://services3.arcgis.com/Oy2JTCD10wkoelxS/arcgis/rest/services/Envirostor_Public_Data_Export/FeatureServer/' +
    (s.haz ? '1' : '0') +
    '/query?' +
    new URLSearchParams({
      where: id + "='" + s.id + "'",
      outFields: id + ',city,county,' + fields,
      returnGeometry: 'false',
      f: 'html',
    })
  )
}
export const profileLink = (s: Site) =>
  'https://www.envirostor.dtsc.ca.gov/public/profile_report?global_id=' + siteId(s)
export function siteOptions(sites: Site[]) {
  const all = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'en'))
  return {
    uses: all(sites.flatMap((s) => s.uses ?? [])),
    media: all(sites.flatMap((s) => s.media ?? [])),
    contaminants: all(sites.flatMap((s) => [...(s.confirmed ?? []), ...(s.potential ?? [])])),
  }
}
export function indexSites(sites: Site[], pin?: Pin): Entry[] {
  const rows = sites.map((site) => ({ site, km: pin ? distance(pin.pos, site.pos) : undefined }))
  const priority = { Active: 0, Certified: 1, Other: 2, Waste: 3 }
  return rows.sort(
    (a, b) =>
      (a.km ?? 0) - (b.km ?? 0) ||
      priority[groupFor(a.site)] - priority[groupFor(b.site)] ||
      a.site.name.localeCompare(b.site.name, 'en') ||
      a.site.id.localeCompare(b.site.id),
  )
}
export function filterSites(rows: Entry[], q: Criteria) {
  const needle = q.text.trim().toLowerCase()
  const counts: Record<Group, number> = { All: 0, Active: 0, Certified: 0, Other: 0, Waste: 0 }
  const hits = rows.filter(({ site: s, km }) => {
    if (km != null && km > q.radius) return false
    if (q.area !== 'bay' && s.c !== q.area) return false
    if (needle && ![s.name, s.city, siteId(s), s.id].some((x) => x.toLowerCase().includes(needle)))
      return false
    if (q.restricted && !s.restricted) return false
    if (q.use && !s.uses?.includes(q.use)) return false
    if (q.media && !s.media?.includes(q.media)) return false
    if (
      q.contaminant &&
      !(q.evidence !== 'potential' && s.confirmed?.includes(q.contaminant)) &&
      !(q.evidence !== 'confirmed' && s.potential?.includes(q.contaminant))
    )
      return false
    const group = groupFor(s)
    counts.All++
    counts[group]++
    return q.group === 'All' || q.group === group
  })
  return { counts, hits }
}

const faq = 'https://wwwn.cdc.gov/TSP/ToxFAQs/ToxFAQsDetails.aspx?faqid='
const epa = 'https://www.epa.gov/assessing-and-managing-chemicals-under-tsca/'
const tph = faq + '423&toxid=75'
const thm = 'https://www.epa.gov/system/files/documents/2024-05/202404-dbpr-101-final.pdf#page=17'
export const guide: Record<string, [string, string]> = {
  'Tetrachloroethylene (PCE)': [
    'Also called perchloroethylene, a solvent historically used in dry cleaning.',
    epa + 'risk-management-perchloroethylene-pce',
  ],
  'Trichloroethylene (TCE)': [
    'A solvent used to remove grease from metal parts.',
    epa + 'risk-evaluation-trichloroethylene-tce-0',
  ],
  'Vinyl chloride': ['A gas used to make PVC, a common plastic.', faq + '281&toxid=51'],
  Benzene: ['A chemical found in gasoline and used to make other chemicals.', faq + '38&toxid=14'],
  Lead: [
    'A metal that can remain in soil after older paint breaks down.',
    'https://www.epa.gov/lead/lead-soil',
  ],
  'TPH-gas': ['A group of petroleum hydrocarbons in the gasoline range.', tph],
  'TPH-diesel': ['A group of petroleum hydrocarbons in the diesel range.', tph],
  'TPH-MOTOR OIL': ['A group of petroleum hydrocarbons in the motor oil range.', tph],
  Chloroform: ['One of a group of chemicals called trihalomethanes.', thm],
  Bromodichloromethane: ['A trihalomethane containing both bromine and chlorine.', thm],
}
