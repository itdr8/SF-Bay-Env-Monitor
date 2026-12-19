import { useState, useMemo, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Waterways, type WaterLayer } from './Waterways'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleHelp,
  Copy,
  FileText,
  FolderOpen,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { county, fmt, type Data, type Site, type Pin } from './data'
import {
  defaults,
  filterSites,
  groupFor,
  guide,
  kinds,
  colors,
  mediaLabel,
  useLabel,
  profileLink,
  radii,
  siteId,
  siteOptions,
  sourceLink,
  title,
  type Criteria,
  type Evidence,
} from './siteData'
import './sites.css'

type Props = {
  d: Data
  waterLayer: WaterLayer
  q: Criteria
  pin?: Pin
  selected?: Site
  results: ReturnType<typeof filterSites>
  update: (patch: Partial<Criteria>) => void
  open: (s: Site) => void
  back: () => void
  close: () => void
  clearLocation: () => void
  passport: (site: Site) => void
}
const snapshot = (d: Data, haz = false) =>
  d.sources.find((v) => v.file === (haz ? 'hazard.json' : 'cleanup.json'))
const distanceText = (km: number) => (km < 1 ? fmt(km * 1000, 0) + ' m' : fmt(km, 2) + ' km')
const locationText = (d: Data, s: Site) =>
  [s.city && title(s.city), d.atlas.regions[s.c].name + ' County'].filter(Boolean).join(' · ')
const compactLabels = (labels: string[]) =>
  labels
    .slice(0, 2)
    .map((s) => (s === 'Tetrachloroethylene (PCE)' ? 'PCE' : s === 'Trichloroethylene (TCE)' ? 'TCE' : s))
    .join(', ') + (labels.length > 2 ? ' +' + (labels.length - 2) : '')

export function FileLegend({ count }: { count: number }) {
  return (
    <div className="paper legend file-legend">
      <div>
        <b>
          {fmt(count, 0)} {count === 1 ? 'record' : 'records'}
        </b>
        <span>DTSC · 2026</span>
      </div>
      {count > 30 && <p className="basis">Select a numbered group to zoom in.</p>}
      <div className="file-key">
        {kinds.slice(1).map((k) => (
          <span key={k}>
            <i style={{ background: colors[k as keyof typeof colors] }} />
            {k === 'Waste' ? 'Waste facility' : k}
          </span>
        ))}
      </div>
    </div>
  )
}
function Options({
  all,
  promoted,
  label = (s) => s,
}: {
  all: string[]
  promoted: string[]
  label?: (s: string) => string
}) {
  const frequent = promoted.filter((s) => all.includes(s))
  const list = (items: string[]) =>
    items.map((v) => (
      <option key={v} value={v}>
        {label(v)}
      </option>
    ))
  return (
    <>
      {frequent.length > 0 && <optgroup label="Common searches">{list(frequent)}</optgroup>}
      <optgroup label="More entries">{list(all.filter((v) => !frequent.includes(v)))}</optgroup>
    </>
  )
}
export function SiteFiles(props: Props) {
  const {
    d,
    q,
    pin,
    results: { hits, counts },
    selected,
    update,
    open,
    close,
    clearLocation,
  } = props
  const options = useMemo(() => siteOptions(d.sites), [d])
  const [limit, show] = useState(24)
  const [more, toggle] = useState(false)
  const [mobileFilters, displayFilters] = useState(false)
  const extraCount = [q.use, q.media, q.contaminant, q.restricted, q.area !== 'bay'].filter(Boolean).length
  const container = useRef<HTMLDivElement>(null)
  const scroll = useRef(0),
    inRecord = useRef(false)
  const expanded = more || !!q.media || q.restricted
  useLayoutEffect(() => {
    const drawer = container.current?.closest('.drawer')
    if (!drawer) return
    if (selected) {
      if (!inRecord.current) scroll.current = drawer.scrollTop
      drawer.scrollTop = 0
    } else drawer.scrollTop = scroll.current
    inRecord.current = !!selected
  }, [selected])
  function patch(partial: Partial<Criteria>) {
    show(24)
    update(partial)
  }
  const active = Object.keys(defaults).some((k) => q[k as keyof Criteria] !== defaults[k as keyof Criteria])
  const activeCount = snapshot(d)?.activeExcluded
  const reset = () => {
    toggle(false)
    patch(defaults)
  }
  return (
    <div className="inside site-panel" ref={container}>
      {selected && <SiteRecord {...props} site={selected} key={selected.id} />}
      <div hidden={!!selected}>
        <div className="file-bar">
          <div className="eyebrow">
            <FolderOpen size={14} /> DTSC · 2026 inventory
          </div>
          <button className="icon" aria-label="Close site files" onClick={close}>
            <X />
          </button>
        </div>
        <h2>{pin ? 'Nearby sites' : 'Site files'}</h2>
        <a href="/cleanup-sites/" className="reading-link">
          Cleanup guide &amp; case studies <ArrowUpRight size={14} />
        </a>
        {pin ? (
          <div className="radius-box">
            <div>
              <span>
                <MapPin size={14} />
                {title(pin.name)}
              </span>
              <button
                onClick={() => {
                  show(24)
                  clearLocation()
                }}
              >
                All counties
              </button>
            </div>
            <div className="radius-picker" role="group" aria-label="Search radius">
              {radii.map((km) => (
                <button key={km} aria-pressed={q.radius === km} onClick={() => patch({ radius: km })}>
                  {km === 0.5 ? '500 m' : km + ' km'}
                </button>
              ))}
            </div>
            <p className="basis">The ring shows search distance only.</p>
          </div>
        ) : (
          <p className="file-sub">
            Browse cleanup records and waste facilities. Drop a pin to search nearby.
          </p>
        )}
        <div className="file-search">
          <Search size={16} />
          <input
            aria-label="Find a site"
            placeholder="Site, city or ID"
            autoComplete="off"
            spellCheck={false}
            maxLength={150}
            value={q.text}
            onChange={(e) => patch({ text: e.target.value })}
          />
          {q.text && (
            <button aria-label="Clear site search" onClick={() => patch({ text: '' })}>
              <X size={15} />
            </button>
          )}
        </div>
        <div className="file-groups" role="group" aria-label="Site status">
          {kinds.map((group) => (
            <button key={group} aria-pressed={q.group === group} onClick={() => patch({ group })}>
              {group}
              <span>{fmt(counts[group], 0)}</span>
            </button>
          ))}
        </div>
        <div className="mobile-file-controls">
          <button aria-expanded={mobileFilters} onClick={() => displayFilters(!mobileFilters)}>
            <SlidersHorizontal size={14} /> {mobileFilters ? 'Hide filters' : 'Filters'}
            {extraCount > 0 && ' · ' + extraCount}
          </button>
          {active && <button onClick={reset}>Reset filters</button>}
        </div>
        <div className={mobileFilters ? 'filter-block shown' : 'filter-block'}>
          <div className="filter-grid">
            {!pin && (
              <select
                aria-label="Site county"
                value={q.area}
                onChange={(e) => patch({ area: e.target.value })}
              >
                <option value="bay">All counties</option>
                {Object.entries(d.atlas.regions)
                  .filter(([id]) => id !== 'bay')
                  .sort((a, b) => a[1].name.localeCompare(b[1].name))
                  .map(([id, r]) => (
                    <option key={id} value={id}>
                      {r.name}
                    </option>
                  ))}
              </select>
            )}
            <select
              className={pin ? 'full' : ''}
              aria-label="Past use"
              value={q.use}
              onChange={(e) => patch({ use: e.target.value })}
            >
              <option value="">Any past use</option>
              <Options
                all={options.uses}
                promoted={[
                  'DRY CLEANING',
                  'RETAIL - SERVICE STATION',
                  'UNDERGROUND STORAGE TANKS',
                  'MANUFACTURING - ELECTRONIC',
                ]}
                label={useLabel}
              />
            </select>
            <select
              className="full"
              aria-label="Contaminant"
              value={q.contaminant}
              onChange={(e) =>
                patch({ contaminant: e.target.value, evidence: e.target.value ? q.evidence : 'confirmed' })
              }
            >
              <option value="">Any contaminant</option>
              <Options all={options.contaminants} promoted={Object.keys(guide)} />
            </select>
            {q.contaminant && (
              <div className="evidence-picker full" role="group" aria-label="Evidence level">
                {(['confirmed', 'potential', 'either'] as Evidence[]).map((e) => (
                  <button key={e} aria-pressed={q.evidence === e} onClick={() => patch({ evidence: e })}>
                    {e === 'either' ? 'Either' : title(e.toUpperCase())}
                  </button>
                ))}
              </div>
            )}
            {expanded && (
              <>
                <select
                  className="full"
                  aria-label="Potential media"
                  value={q.media}
                  onChange={(e) => patch({ media: e.target.value })}
                >
                  <option value="">Any potential medium</option>
                  {options.media.map((m) => (
                    <option key={m} value={m}>
                      {mediaLabel(m)}
                    </option>
                  ))}
                </select>
                <label className="full">
                  <input
                    type="checkbox"
                    checked={q.restricted}
                    onChange={(e) => patch({ restricted: e.target.checked })}
                  />{' '}
                  Land use restriction listed
                </label>
              </>
            )}
          </div>
          <div className="file-tools">
            <button
              aria-expanded={expanded}
              onClick={() => {
                if (expanded) patch({ media: '', restricted: false })
                toggle(!expanded)
              }}
            >
              <SlidersHorizontal size={14} />
              {expanded
                ? q.media || q.restricted
                  ? 'Clear extra filters'
                  : 'Fewer filters'
                : 'More filters'}
            </button>
            {active && <button onClick={reset}>Reset filters</button>}
          </div>
        </div>
        {!mobileFilters && extraCount > 0 && (
          <div className="mobile-filter-summary">
            {[
              q.area !== 'bay' ? d.atlas.regions[q.area].name : '',
              q.use ? useLabel(q.use) : '',
              q.contaminant
                ? (q.evidence === 'either' ? 'Either' : title(q.evidence.toUpperCase())) +
                  ' · ' +
                  q.contaminant
                : '',
              q.media ? mediaLabel(q.media) : '',
              q.restricted ? 'Restriction listed' : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        )}
        <div className="results-label" aria-live="polite">
          <b>
            {fmt(hits.length, 0)} {hits.length === 1 ? 'record' : 'records'}
          </b>
          <span>{pin ? 'Nearest first' : 'By status & name'}</span>
        </div>
        {!hits.length && (
          <div className="file-empty">
            <p>
              No matching mapped records.{' '}
              {q.group === 'Waste' && (q.use || q.contaminant || q.media || q.restricted)
                ? 'Waste permits do not include these cleanup fields.'
                : 'Try another radius or fewer filters.'}
            </p>
            <button onClick={reset}>Reset search</button>
          </div>
        )}
        <ul className="file-list">
          {hits.slice(0, limit).map(({ site, km }) => (
            <li key={site.id}>
              <button data-site={siteId(site)} onClick={() => open(site)}>
                <i style={{ background: colors[groupFor(site)] }} />
                <div>
                  <b>{title(site.name)}</b>
                  <small>
                    {km != null ? distanceText(km) : title(site.city || d.atlas.regions[site.c].name)} ·{' '}
                    {site.status}
                  </small>
                  <small>
                    {site.confirmed?.length
                      ? 'Confirmed · ' + compactLabels(site.confirmed)
                      : site.haz
                        ? 'Waste · ' + site.type
                        : 'DTSC · ' + siteId(site)}
                  </small>
                </div>
                <ChevronRight size={16} />
              </button>
            </li>
          ))}
        </ul>
        {hits.length > limit && (
          <button className="load-files" onClick={() => show(limit + 24)}>
            Show next {Math.min(24, hits.length - limit)} records
          </button>
        )}
        <p className="note">
          Records may share locations.{' '}
          {activeCount ? activeCount + ' active records lack usable coordinates. ' : ''}Other includes
          referrals and inactive cases. Waste facilities use a separate permit inventory.
        </p>
      </div>
    </div>
  )
}

function RecordBlock({ title: heading, children }: { title: string; children: ReactNode }) {
  return (
    <section className="record-block">
      <h3>{heading}</h3>
      {children}
    </section>
  )
}
function Concerns({
  values,
  notes,
  evidence,
  onChoose,
}: {
  values: string[]
  notes?: string[]
  evidence: 'potential' | 'confirmed'
  onChoose: (name: string, e: Evidence) => void
}) {
  const [picked, pick] = useState('')
  const [all, reveal] = useState(false)
  const def = guide[picked]
  return (
    <>
      <div className="concerns">
        {(all ? values : values.slice(0, 8)).map((v) => (
          <button key={v} aria-pressed={picked === v} onClick={() => pick(picked === v ? '' : v)}>
            {v}
            {guide[v] && <CircleHelp size={12} aria-hidden />}
          </button>
        ))}
        {values.length > 8 && (
          <button className="reveal" onClick={() => reveal(!all)}>
            {all ? 'Show fewer' : '+' + (values.length - 8) + ' more'}
          </button>
        )}
      </div>
      {!values.length && !notes?.length && <p>Not reported</p>}
      {notes?.map((n) => (
        <p key={n} className="basis">
          Source note · {n}
        </p>
      ))}
      {picked && (
        <div className="chemical-note">
          <b>{picked}</b>
          {def && (
            <p>
              {def[0]}{' '}
              <a href={def[1]} target="_blank" rel="noreferrer">
                Agency guide ↗
              </a>
            </p>
          )}
          <button onClick={() => onChoose(picked, evidence)}>
            Find {evidence} listings across the Bay <ArrowUpRight size={14} />
          </button>
        </div>
      )}
    </>
  )
}
function SiteRecord({
  d,
  waterLayer,
  site: s,
  pin,
  results,
  back,
  close,
  passport,
  update,
  clearLocation,
  open,
}: Props & { site: Site }) {
  const [shared, mark] = useState(false)
  const [manual, fallback] = useState('')
  const located = county(d, s.pos)
  const km = pin
    ? results.hits.find((r) => r.site.pos[0] === s.pos[0] && r.site.pos[1] === s.pos[1])?.km
    : undefined
  const same = d.sites.filter((row) => row.id !== s.id && row.pos[0] === s.pos[0] && row.pos[1] === s.pos[1])
  const listed = s.confirmed ?? []
  const possible = s.potential ?? []
  const overlap = possible.filter((x) => listed.includes(x)).length
  function otherSites(name: string, evidence: Evidence) {
    if (pin) clearLocation()
    update({ ...defaults, contaminant: name, evidence })
  }
  async function share() {
    const url = 'https://sfbay.fanj.net/#site=' + siteId(s)
    try {
      await navigator.clipboard.writeText(url)
      mark(true)
    } catch {
      fallback(url)
    }
  }
  return (
    <article className="site-record" data-testid="site-record">
      <div className="file-bar">
        <button className="file-back" onClick={back}>
          <ArrowLeft size={16} /> {pin ? 'Nearby sites' : 'Site files'}
        </button>
        <button className="icon" aria-label="Close site files" onClick={close}>
          <X />
        </button>
      </div>
      <div className="record-label">
        <span>
          <i style={{ background: colors[groupFor(s)] }} />
          {s.status}
        </span>
        <span>
          {s.haz ? 'EPA' : 'DTSC'} · {siteId(s)}
        </span>
      </div>
      <h2>{title(s.name)}</h2>
      <p className="file-sub">
        {locationText(d, s)}
        {km != null ? ' · ' + distanceText(km) + ' from pin' : ''}
      </p>
      {located !== s.c && (
        <p className="coord-note">
          {located
            ? 'Agency county differs from the mapped point (' +
              d.atlas.regions[located].name +
              ' County). The passport uses the point.'
            : 'The supplied point is outside the atlas boundary. No local passport is available.'}
        </p>
      )}
      <div className="record-actions">
        <a className="primary" href={sourceLink(s)} target="_blank" rel="noreferrer">
          DTSC record <ArrowUpRight size={14} />
        </a>
        <button className="secondary" onClick={share}>
          {shared ? <Check size={14} /> : <Copy size={14} />}
          {shared ? 'Copied' : 'Copy site link'}
        </button>
      </div>
      {manual && (
        <input
          className="site-link"
          aria-label="Site link"
          value={manual}
          readOnly
          onFocus={(e) => e.target.select()}
        />
      )}
      {!s.haz && d.casePages[siteId(s)] && (
        <a href={d.casePages[siteId(s)]} className="reading-link">
          Read case study &amp; source document <ArrowUpRight size={14} />
        </a>
      )}
      <dl className="file-meta">
        <dt>{s.haz ? 'Facility type' : 'Program'}</dt>
        <dd>{s.type || 'Not reported'}</dd>
        <dt>{s.haz ? 'Permit effective' : 'Status date'}</dt>
        <dd>{s.date || 'Not reported'}</dd>
        {s.haz ? (
          <>
            <dt>Permit expiry</dt>
            <dd>{s.expires || 'Not reported'}</dd>
          </>
        ) : (
          <>
            <dt>Land use restriction</dt>
            <dd>{s.restricted == null ? 'Not reported' : s.restricted ? 'Listed' : 'None listed'}</dd>
          </>
        )}
      </dl>
      {s.haz ? (
        <p className="note">
          This is a waste facility permit record. Its status does not establish a release. The permit
          dataset does not report cleanup contaminants.
        </p>
      ) : (
        <>
          <RecordBlock title="Past use">
            {s.uses?.length ? <p>{s.uses.map(useLabel).join(' · ')}</p> : <p>Not reported</p>}
          </RecordBlock>
          <RecordBlock title="Potentially affected media">
            {s.media?.length ? (
              <div className="media-pills">
                {s.media.map((v) => (
                  <span key={v} title={'DTSC code ' + v}>
                    {mediaLabel(v)}
                  </span>
                ))}
              </div>
            ) : (
              <p>Not reported</p>
            )}
            {s.media?.includes('SV') && (
              <p className="basis">
                Soil vapor alone does not establish exposure indoors.{' '}
                <a
                  href="https://www.epa.gov/vaporintrusion/what-vapor-intrusion"
                  target="_blank"
                  rel="noreferrer"
                >
                  EPA guide ↗
                </a>
              </p>
            )}
          </RecordBlock>
          <RecordBlock title={'Confirmed concerns' + (listed.length ? ' · ' + listed.length : '')}>
            <Concerns values={listed} notes={s.confirmedNotes} evidence="confirmed" onChoose={otherSites} />
          </RecordBlock>
          <RecordBlock title="Potential concerns">
            {overlap > 0 && (
              <p>
                {overlap === possible.length ? 'All ' + overlap : overlap} also appear in the confirmed
                list.
              </p>
            )}
            {(!overlap || overlap < possible.length || !!s.potentialNotes) && (
              <Concerns
                values={possible.filter((x) => !listed.includes(x))}
                notes={s.potentialNotes}
                evidence="potential"
                onChoose={otherSites}
              />
            )}
          </RecordBlock>
        </>
      )}
      <Waterways layer={waterLayer} />
      <p className="note record-caveat">
        DTSC snapshot · {snapshot(d, s.haz)?.coverage}. Points are approximate. A status date is not a
        cleanup timeline. Listings do not measure concentration, exposure or risk at nearby homes. Missing
        fields are not evidence of absence.
      </p>
      {!s.haz && (
        <>
          <a className="record-source" href={profileLink(s)} target="_blank" rel="noreferrer">
            <FileText size={15} /> EnviroStor case file <ArrowUpRight size={14} />
          </a>
          <p className="basis">If EnviroStor limits access, use the DTSC record above.</p>
        </>
      )}
      {same.length > 0 && (
        <details className="same-point">
          <summary>
            {same.length} other {same.length === 1 ? 'record' : 'records'} at this point
          </summary>
          {same.map((r) => (
            <button key={r.id} onClick={() => open(r)}>
              {title(r.name)} · {siteId(r)} <ChevronRight size={14} />
            </button>
          ))}
        </details>
      )}
      {located && (
        <button className="text-button" onClick={() => passport(s)}>
          <MapPin size={15} /> Eco Passport here <ChevronRight size={15} />
        </button>
      )}
    </article>
  )
}
