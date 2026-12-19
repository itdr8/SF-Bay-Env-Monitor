import { useState, useMemo, useRef, useEffect, type ReactNode } from 'react'
import { Waterways, type WaterLayer } from './Waterways'
import { countyPath } from './data'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Droplets,
  Factory,
  Flame,
  MapPin,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  TrainFront,
  TreePine,
  Waves,
  Wind,
  X,
} from 'lucide-react'
import {
  matchedChange,
  modelSupport,
  stationReading,
  display,
  fmt,
  get,
  grade,
  groups,
  info,
  landmarks,
  passport,
  short,
  titles,
  zero,
  type Data,
  type Metric,
  type Pillar,
  type Pin,
  type Lever,
  type Place,
} from './data'
import Chart from './Chart'
import Bridge from './Bridge'

export type Settings = {
  d: Data
  c: string
  y: number
  k: Metric
  l: Lever
  pillar: Pillar
  change: (year: number) => void
  metric: (k: Metric) => void
  region: (c: string) => void
}
function Region({
  d,
  c,
  region,
  label = 'Region',
}: Pick<Settings, 'd' | 'c' | 'region'> & { label?: string }) {
  return (
    <label className="region">
      <MapPin size={14} />
      <span>
        {d.atlas.regions[c].name}
        {c === 'bay' ? ' · 9 counties' : ' County'}
      </span>
      <ChevronDown size={14} />
      <select aria-label={label} value={c} onChange={(e) => region(e.target.value)}>
        {[
          'bay',
          ...Object.keys(d.atlas.regions)
            .filter((x) => x !== 'bay')
            .sort(),
        ].map((id) => (
          <option key={id} value={id}>
            {d.atlas.regions[id].name}
          </option>
        ))}
      </select>
    </label>
  )
}
function MetricMenu({ k, pillar, metric }: Pick<Settings, 'k' | 'pillar' | 'metric'>) {
  return (
    <label className="metric-menu">
      {info[k][2]}
      {k === 'pm' ? ' · PM₂.₅' : ''}
      <ChevronDown size={15} />
      <select aria-label="Map metric" value={k} onChange={(e) => metric(e.target.value as Metric)}>
        {groups[pillar].map((m) => (
          <option key={m} value={m}>
            {info[m][2]} ({info[m][0]})
          </option>
        ))}
      </select>
    </label>
  )
}
function coverage({ d, c, k, y }: Settings) {
  const r = d.atlas.regions[c]
  if (y > 2025) {
    return (r.forecast[k]?.[y] ? 'Scenario · ' : 'Too few years · ') + modelSupport(d, c, k)
  }
  const row = r.observed[y]
  if (row[k] == null) return 'No qualifying annual data · ' + y
  if (c === 'bay' && row[k + 'Counties'] < 3)
    return 'Regional value withheld · ' + row[k + 'Counties'] + ' of 9 counties · ' + y
  return (
    row[k + 'N'] +
    ' station' +
    (row[k + 'N'] === 1 ? '' : 's') +
    (c === 'bay' ? ' · ' + row[k + 'Counties'] + ' of 9 counties' : '') +
    ' · ' +
    y
  )
}
export function Overview({
  s,
  simulate,
  files,
  children,
}: {
  s: Settings
  simulate: () => void
  files: () => void
  children: ReactNode
}) {
  const { d, c, k, l, pillar, y, change, metric } = s
  const value = get(d, c, y, k, l)
  const land = pillar === 'Land'
  const changePair = useMemo(() => matchedChange(d, c, y, k), [d, c, y, k])
  const side: Metric[] =
    pillar === 'Air'
      ? ['peak', 'high', 'pm', 'ozone', 'no2']
      : land
        ? ['active', 'certified', 'pct']
        : ['temp', 'do']
  const sites = d.atlas.regions[c].land
  return (
    <>
      <div className="cover">
        <Bridge />
        <div>
          <Region {...s} />
          <h1>{titles[pillar]}</h1>
        </div>
      </div>
      <div className="inside summary">
        <MetricMenu {...s} />
        <div className="reading">
          <strong data-testid="reading">{display(k, value)}</strong> <span>{info[k][1]}</span>
          {changePair && (
            <small
              data-testid="matched"
              title={fmt(changePair.base, 2) + ' → ' + fmt(changePair.now, 2) + ' ' + info[k][1]}
            >
              {changePair.pct === 0 ? '≈' : changePair.pct > 0 ? '↑' : '↓'} {Math.abs(changePair.pct)}% vs
              2016
            </small>
          )}
        </div>
        <div className="note">
          {land
            ? k === 'active' && y > 2026
              ? 'Policy scenario · ' + y
              : '2026 snapshot · held across years'
            : coverage(s)}
        </div>
        {changePair && (
          <div className="basis">
            Trend · {changePair.count} matched station{changePair.count === 1 ? '' : 's'}
            {c === 'bay' ? ' in ' + changePair.counties + ' counties' : ''} · {fmt(changePair.base)} →{' '}
            {fmt(changePair.now)}
          </div>
        )}
        {!land && c === 'bay' && y <= 2025 && y > 2016 && value != null && !changePair && (
          <div className="basis">Insufficient matches with 2016</div>
        )}
        {land ? (
          <div className="land-note">
            <button className="file-entry" onClick={files}>
              <Factory size={16} /> Browse site files <ArrowRight size={15} />
            </button>
            <b>{fmt(sites.tracts, 0)} census tracts</b>
            <p>
              CalEnviroScreen 5.0 ranks communities across California. A higher percentile means greater
              combined burden. Gray marks missing scores.
            </p>
          </div>
        ) : (
          <Chart {...s} change={change} />
        )}
        {!land && y > 2025 && value != null && (
          <div className="ranges">
            80% {display(k, get(d, c, y, k, l, 1))}–{display(k, get(d, c, y, k, l, 2))} · 95%{' '}
            {display(k, get(d, c, y, k, l, 3))}–{display(k, get(d, c, y, k, l, 4))}
          </div>
        )}
        <div className="stats">
          {side
            .filter((m) => m !== k)
            .slice(0, 2)
            .map((m) => (
              <button key={m} onClick={() => metric(m)}>
                <span>
                  {info[m][0]}
                  <ArrowUpRight size={12} />
                </span>
                <b>{display(m, get(d, c, y, m, l))}</b> <small>{info[m][1]}</small>
              </button>
            ))}
          {pillar === 'Water' && (
            <div>
              <span>O₂ stations</span>
              <b>{y > 2025 ? '—' : (d.atlas.regions[c].observed[y].doN ?? '—')}</b>
            </div>
          )}
        </div>
        <button className="text-button" onClick={simulate}>
          <SlidersHorizontal size={16} />
          Simulate 2031
          <ArrowRight size={16} />
        </button>
        {c !== 'bay' && (
          <a className="reading-link" href={countyPath(d.atlas.regions[c].name)}>
            Read the {d.atlas.regions[c].name} County report <ArrowUpRight size={14} />
          </a>
        )}
        {children}
      </div>
    </>
  )
}
export function PanelTitle({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children?: ReactNode
}) {
  return (
    <div className="panel-title">
      <div>
        {children}
        <h2>{title}</h2>
      </div>
      <button className="icon" aria-label="Close panel" onClick={close}>
        <X />
      </button>
    </div>
  )
}
function localLink(pin: Pin, digits: number) {
  const params = new URLSearchParams({
    lat: String(+pin.pos[1].toFixed(digits)),
    lng: String(+pin.pos[0].toFixed(digits)),
  })
  return 'https://sfbay.fanj.net/#' + params
}
export function Passport({
  pin,
  waterLayer,
  s,
  close,
  simulate,
  compare,
  nearby,
  compact = false,
}: {
  pin: Pin
  waterLayer: WaterLayer
  s: Settings
  close: () => void
  simulate: () => void
  compare: () => void
  nearby: () => void
  compact?: boolean
}) {
  const { d, l } = s
  const { air, water, tract, active, badge, sites } = useMemo(() => passport(d, pin), [d, pin])
  const [shared, mark] = useState('Share this spot')
  const a = air.item.years[2025]
  const last = Object.entries(water.item.last ?? {}).sort((a, b) => b[1][0].localeCompare(a[1][0]))[0]
  const median = Object.entries(d.atlas.regions)
    .filter(([id]) => id !== 'bay')
    .map(([, r]) => r.observed[2025].pm)
    .filter(Number.isFinite)
    .sort((a, b) => a - b)
  const delta =
    a.pm - (median[Math.floor((median.length - 1) / 2)] + median[Math.floor(median.length / 2)]) / 2
  const [choosing, choose] = useState(false)
  const [fallback, offer] = useState('')
  const choice = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (choosing) choice.current?.scrollIntoView({ block: 'nearest' })
  }, [choosing])
  async function share(digits: number) {
    const link = localLink(pin, digits)
    choose(false)
    offer('')
    try {
      await navigator.clipboard.writeText(link)
      mark('Link copied')
      setTimeout(() => mark('Share this spot'), 2200)
    } catch {
      offer(link)
      mark('Share this spot')
    }
  }
  return (
    <div className={'passport inside ' + (compact ? 'compact' : '')}>
      <PanelTitle title={pin.name} close={close}>
        <div className="eyebrow">
          <MapPin size={12} /> Bay Area Eco Passport
        </div>
      </PanelTitle>
      <div className="coords">
        {d.atlas.regions[pin.c].name} · {pin.pos[1].toFixed(4)}° N {(-pin.pos[0]).toFixed(4)}° W
      </div>
      <div className="stamp">
        <TreePine size={16} />
        {badge}
      </div>
      {pin.detail && (
        <p className="note detail">
          {pin.source} · {pin.detail}
        </p>
      )}
      <button className="outlook" onClick={simulate}>
        <span>2031 scenario grade</span>
        <b data-testid="grade">{grade(d, pin.c, l, tract?.pct)}</b>
        <ChevronRight size={16} />
      </button>
      <div className="passport-part">
        <h3>
          <Wind />
          Nearest 2025 PM₂.₅ monitor
        </h3>
        <p>
          {air.item.name} · {fmt(air.km)} km
        </p>
        <b>{fmt(a.pm)} µg/m³</b> · {fmt(Math.abs(delta))} {delta >= 0 ? 'above' : 'below'} the
        reporting-county median.
        {!compact && <Chart {...s} k="pm" station={air.item} change={undefined} />}
        <p>
          {a.clean} low days · {a.high} high-PM days out of {a.pmN} measured. High PM can include smoke.
        </p>
      </div>
      <div className="passport-part">
        <h3>
          <Factory />
          Land &amp; cleanup
        </h3>
        <p>
          {tract?.pct != null
            ? `Tract ${tract.geoid} · ${fmt(tract.pct, 0)} / 100 statewide`
            : 'No scored tract at this pin.'}
        </p>
        {tract?.diesel != null && <p>Diesel PM percentile · {fmt(tract.diesel, 0)}/100</p>}
        <p>
          {sites.filter((x) => x.km <= 5).length} records within 5 km · {active} active cleanups
        </p>
        <p>
          Nearest · {short(sites[0].item.name || sites[0].item.id)} ({fmt(sites[0].km, 2)} km) ·{' '}
          {sites[0].item.status}
          {sites[0].item.date ? ' · ' + sites[0].item.date : ''}
        </p>
        <button className="file-entry" onClick={nearby}>
          <MapPin size={14} /> Browse nearby sites <ArrowRight size={14} />
        </button>
      </div>
      <div className="passport-part">
        <h3>
          <Droplets />
          Nearest water station
        </h3>
        <p>
          {water.item.name} · {fmt(water.km)} km
        </p>
        {last && (
          <p>
            <b>
              {fmt(last[1][1])} {last[0] === 'cond' ? 'µS/cm' : info[last[0] as Metric][1]}
            </b>{' '}
            {last[0] === 'cond' ? 'conductance' : last[0] === 'do' ? 'oxygen' : 'temperature'} ·{' '}
            {last[1][0]} · {water.item.source}
          </p>
        )}
      </div>
      <Waterways layer={waterLayer} />
      <a className="reading-link" href={countyPath(d.atlas.regions[pin.c].name)}>
        {d.atlas.regions[pin.c].name} County report <ArrowUpRight size={14} />
      </a>
      <p className="note">
        Nearby stations describe their own locations. The grade illustrates a scenario and has no medical
        meaning.
      </p>
      <div className="actions">
        <button
          className="primary"
          aria-expanded={choosing}
          onClick={() => {
            offer('')
            choose(!choosing)
          }}
        >
          {shared === 'Link copied' ? <Check /> : <Copy />}
          {shared}
        </button>
        <button className="secondary" onClick={compare}>
          Compare
        </button>
      </div>
      {choosing && (
        <div className="permission" ref={choice}>
          <p>
            Anyone with the link can see the coordinates. Approximate rounds to 0.01° and may shift the pin
            across a boundary. Neither option includes a name.
          </p>
          <div className="actions">
            <button className="primary" onClick={() => share(2)}>
              Copy approximate
            </button>
            <button className="secondary" onClick={() => share(6)}>
              Copy exact
            </button>
          </div>
        </div>
      )}
      {fallback && (
        <input readOnly aria-label="Spot link" onFocus={(e) => e.target.select()} value={fallback} />
      )}
    </div>
  )
}
const levers = [
  { title: 'Clean mobility & ports', icon: TrainFront, detail: 'NO₂ −25% · PM₂.₅ −7%', metric: 'no2' },
  {
    title: 'Wildfire resilience',
    icon: Flame,
    detail: 'Peaks −20% · high days −30% · PM₂.₅ −6%',
    metric: 'peak',
  },
  {
    title: 'Water & site remediation',
    icon: Waves,
    detail: 'O₂ +0.35 mg/L · active sites −25%',
    metric: 'do',
  },
] as const
export function Simulator({
  s,
  update,
  close,
}: {
  s: Settings
  update: (l: Lever) => void
  close: () => void
}) {
  const { d, c, l, k, metric } = s
  const test =
    k === 'temp' || k === 'ozone' || k === 'pct' || k === 'pollution' || k === 'certified' ? 'pm' : k
  return (
    <div className="inside simulator">
      <PanelTitle title="What if?" close={close}>
        <div className="eyebrow">2031 policy scenario</div>
      </PanelTitle>
      <Region {...s} />
      <div className="sim-stats">
        {(['pm', 'no2', 'do', 'active', 'peak', 'high'] as Metric[]).map((m) => (
          <button key={m} className={test === m ? 'on' : ''} onClick={() => metric(m)}>
            <span>{info[m][0]}</span>
            <b data-testid={'sim-' + m}>{display(m, get(d, c, 2031, m, l))}</b> <small>{info[m][1]}</small>
          </button>
        ))}
      </div>
      {test !== 'active' ? (
        <>
          <p className="basis">Model inputs · {modelSupport(d, c, test)}</p>
          <Chart {...s} y={2031} k={test} change={undefined} />
        </>
      ) : (
        <p className="note">
          Active inventory held from 2026, then reduced linearly with remediation. No new cases assumed.
        </p>
      )}
      {test !== 'active' && (
        <p className="note">
          {info[test][0]} ·{' '}
          {get(d, c, 2031, test, l) != null
            ? '95% range ' +
              display(test, get(d, c, 2031, test, l, 3)) +
              '–' +
              display(test, get(d, c, 2031, test, l, 4)) +
              ' ' +
              info[test][1]
            : 'Insufficient years'}
        </p>
      )}
      <div className="sim-heading">
        <b>Policy intensity</b>
        <button onClick={() => update(zero)}>
          <RotateCcw size={12} /> Reset
        </button>
      </div>
      {levers.map(({ title, detail, icon: Icon }, i) => (
        <label key={title} className="lever">
          <span>
            <Icon size={16} />
            {title}
            <b>{l[i]}%</b>
          </span>
          <input
            type="range"
            aria-label={title}
            value={l[i]}
            onChange={(e) => {
              const next: Lever = [...l]
              next[i] = Number(e.target.value)
              update(next)
            }}
          />
          <small>At full intensity · {detail}</small>
        </label>
      ))}
      <p className="note">
        Illustrative assumptions, not measured policy effects. All changes ramp up to 2031.
      </p>
    </div>
  )
}
export function Compare({ s, pin, close }: { s: Settings; pin?: Pin; close: () => void }) {
  const { d, y, l } = s
  const [a, setA] = useState(pin ? 'pin' : s.c === 'bay' ? '001' : s.c)
  const [b, setB] = useState(pin ? 'bay' : '075')
  const options = [
    ...Object.keys(d.atlas.regions)
      .sort()
      .map((id) => ({ id, name: d.atlas.regions[id].name })),
    ...(pin ? [{ id: 'pin', name: pin.name }] : []),
    ...landmarks.map((p, i) => ({ id: 'p' + i, name: p.name })),
  ]
  const lookup = (id: string): Place | undefined =>
    id === 'pin' ? pin : id.startsWith('p') ? landmarks[Number(id.slice(1))] : undefined
  const left = useMemo(() => {
    const p = lookup(a)
    return p && passport(d, p)
  }, [a, d, pin])
  const right = useMemo(() => {
    const p = lookup(b)
    return p && passport(d, p)
  }, [b, d, pin])
  const val = (id: string, spot: typeof left, k: Metric) => {
    if (!spot) return get(d, id, y, k, l)
    if (k === 'pct') return spot.tract?.pct
    if (y > 2025) return get(d, lookup(id)!.c, y, k, l)
    return stationReading((k === 'do' ? spot.water : spot.air).item.years[y], k)
  }
  return (
    <div className="inside comparison">
      <PanelTitle title="Side by side" close={close}>
        <div className="eyebrow">
          Compare · {y}
          {y > 2025 ? ' scenario' : ''}
        </div>
      </PanelTitle>
      <div className="selectors">
        {[a, b].map((id, i) => (
          <select
            key={i}
            value={id}
            aria-label={i ? 'Compare right' : 'Compare left'}
            onChange={(e) => (i ? setB : setA)(e.target.value)}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        ))}
      </div>
      {(['pm', 'no2', 'ozone', 'do', 'pct'] as Metric[]).map((k) => {
        const x = val(a, left, k),
          z = val(b, right, k),
          max = Math.max(x ?? 0, z ?? 0, 1)
        return (
          <div key={k} className="versus">
            <div>
              {info[k][0]} · {info[k][1]} {k === 'pct' ? '(2026)' : ''}
            </div>
            <div className="pair">
              {[x, z].map((v, i) => (
                <div key={i}>
                  <b>{display(k, v)}</b>
                  <i style={{ width: ((v ?? 0) / max) * 100 + '%' }} />
                </div>
              ))}
            </div>
          </div>
        )
      })}
      <p className="note">
        {y > 2025 && <>Scenario inputs for each county vary. NO₂ ends by 2023 and Napa air by 2021. </>}Bars
        are relative to the larger value in each pair. Spots use the passport stations and tract, then
        county forecasts from 2026. Dashes indicate missing data.
      </p>
    </div>
  )
}
export const stories = [
  {
    title: 'Smoke & silence',
    year: 2020,
    k: 'pm',
    c: 'bay',
    pos: [-122.25, 37.86],
    zoom: 8.5,
    icon: Wind,
    subtitle: 'A quiet spring, a smoky fall',
    text: 'From March 17 to May 31, regional NO₂ averaged 4.3 ppb, down from 5.7 the previous spring. The annual mean of station PM₂.₅ peaks rose to 139 µg/m³. Thirteen of 17 qualifying stations hit their annual high on September 11.',
  },
  {
    title: 'An orange November',
    year: 2018,
    k: 'peak',
    c: 'bay',
    pos: [-122.24, 37.93],
    zoom: 8,
    icon: Flame,
    subtitle: 'See the Camp Fire from orbit',
    text: 'On November 9, Terra looked down on Northern California as smoke spread from the Camp Fire. The regional mean of station peaks reached 165 µg/m³ that year. Eleven of 15 stations peaked on November 16.',
  },
  {
    title: 'Across the East Bay',
    year: 2025,
    k: 'pct',
    c: '001',
    pos: [-122.274, 37.804],
    zoom: 11.2,
    icon: Factory,
    subtitle: 'What changes block by block?',
    text: 'Follow the shoreline from the Port of Oakland into the hills. The 2026 screening map combines pollution and population vulnerability. Select a tract to inspect its percentile and nearby cleanup records.',
  },
  {
    title: 'Breathing underwater',
    year: 2025,
    k: 'do',
    c: 'bay',
    pos: [-122.255, 37.757],
    zoom: 9.4,
    icon: Droplets,
    subtitle: 'Take the USGS research cruise',
    text: 'Trace the chain of sampling stations down the Bay. Oxygen varies with mixing, temperature, season and depth. These cruise readings come from one meter below the surface. Select a dot to inspect a station.',
  },
] as const
export function Stories({
  index,
  choose,
  close,
}: {
  index: number
  choose: (n: number) => void
  close: () => void
}) {
  return (
    <div className="inside stories">
      <PanelTitle title="Field stories" close={close}>
        <div className="eyebrow">Guided map tours</div>
      </PanelTitle>
      {stories.map(({ title, year, icon: Icon, subtitle, text }, i) => (
        <div key={title} className={'story ' + (index === i ? 'selected' : '')}>
          <button onClick={() => choose(i)}>
            <div className="badge">
              <Icon />
            </div>
            <div>
              <span>
                {String(i + 1).padStart(2, '0')} / {i === 2 ? '2026 snapshot' : year}
              </span>
              <h3>{title}</h3>
              <p>{subtitle}</p>
            </div>
            <ChevronRight size={16} />
          </button>
          {index === i && (
            <div className="story-copy">
              {text}
              <button className="text-button" onClick={() => choose((i + 1) % stories.length)}>
                Next story
                <ArrowRight size={16} />
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
function connectSwitch(node: HTMLButtonElement | null) {
  if (node) document.dispatchEvent(new Event('atlas-privacy-mount'))
}

export function AnalyticsSwitch({ compact = false }: { compact?: boolean }) {
  return (
    <button type="button" data-privacy-settings="" ref={connectSwitch}>
      {compact && <ShieldCheck />}
      {compact ? 'Analytics' : 'Web analytics'} <b />
    </button>
  )
}

export function Sources({ d, close }: { d: Data; close: () => void }) {
  return (
    <div className="inside sources">
      <PanelTitle title="Methodology & sources" close={close}>
        <div className="eyebrow">
          <BookOpen size={14} /> Atlas guide
        </div>
      </PanelTitle>
      <p>
        2016–2025 are observation years. The dashed line shows conditional scenarios for 2026–2031. Blank
        values stay missing. This atlas does not report current conditions.
      </p>
      <a className="reading-link" href="/methodology/">
        Read the full methodology <ArrowUpRight size={14} />
      </a>
      <a className="reading-link" href="/cleanup-sites/">
        Explore the cleanup guide <ArrowUpRight size={14} />
      </a>
      <h3>Air</h3>
      <p>
        EPA daily means for PM₂.₅ and NO₂, daily maximum 8-hour ozone in ppb. Instruments at a station are
        averaged per day. Station means need 90 days for county summaries, 270 for peaks and high-day rates.
        Peaks are averaged across stations. Low PM is ≤9 µg/m³, high PM is ≥35.5, a smoke proxy with other
        possible causes. Rates are annualized to 365 days. Passports show measured counts.
      </p>
      <p>
        Napa ends in May 2021. NO₂ lacks qualifying 2024–25 observations. Only one county reported
        qualifying ozone in 2025. Coverage changes can move averages.
      </p>
      <h3>Land</h3>
      <p>
        Statewide CalEnviroScreen 5.0 percentiles use the median scored tract per area. DTSC dots show
        active and certified cleanups plus hazardous-waste facilities. A status date is a milestone, not a
        complete history. Site counts describe records, which may share locations. Snapshots stay fixed as
        the timeline moves.
      </p>
      <h3>Site files</h3>
      <p>
        DTSC export dates are listed in the source register. Counts are mapped records, including cases that
        share coordinates. Active is the agency status. Certified includes follow-up and maintenance
        variants. Other includes referrals, evaluations and closed cases. Waste denotes a separate facility
        inventory.
      </p>
      <p>
        A confirmed concern is a substance or material in DTSC’s confirmed list. A potential concern may
        also appear there. The potential media field applies to the site as a whole. It does not connect a
        substance to a particular sample. Status-only entries are shown separately. Missing fields provide
        no assurance of safety.
      </p>
      <p>
        Filters use exact source labels. Nearby searches use straight-line distance to a site point. A
        search ring does not show a plume or exposure zone. Chemical guides give general context only. The
        official record may contain newer information.
      </p>
      <h3>Water</h3>
      <p>
        CEDEN and USGS cruise samples are averaged by station-day and year. Each county uses the median
        station mean. USGS NWIS daily stations add local context only. Sampling intensity, salinity, season,
        depth and tides differ.
      </p>
      <h3>From measurements to scenarios</h3>
      <p>
        Observed levels use the reporting network each year. Regional values require three counties. The
        percentage badge uses only stations qualifying in both years, with at least six matched counties for
        a regional change. Each year is re-aggregated with the same counties and station set. A zero
        baseline has no percentage change. Hollow air markers show short records excluded from annual
        comparisons. The region weights reporting counties equally. Models need at least six annual values,
        with at least three reporting counties per regional year. The Theil–Sen slope is the median pairwise
        slope. The median fitted level at the last qualifying year is extended by damping the slope by 0.72
        each year, including any gap to 2026.
      </p>
      <p>
        For episodic peaks and high days, a 75% weight on the historical mean and 25% on the trend keeps
        rare fire years in view. Their ranges resample historical years shifted to the scenario center.
      </p>
      <p>
        For other metrics, shading marks central 80% and 95% prediction ranges from 1,000 seeded residual
        resamples, refitting and adding annual noise. Short records, shifts in coverage, correlated weather
        and new extremes limit reliability. Policy assumptions move the entire range without modeling extra
        policy uncertainty.
      </p>
      <p>
        At 100%, mobility cuts NO₂ 25% and PM₂.₅ 7%. Smoke resilience cuts PM₂.₅ 6%, peaks 20% and high days
        30%. Remediation adds 0.35 mg/L oxygen and reduces the 2026 active inventory 25% by 2031 with no new
        cases. Changes scale linearly, starting at zero in 2025 (2026 for sites). These are illustrative
        choices.
      </p>
      <h3>Eco Passport</h3>
      <p>
        Distances are great-circle kilometers. Air uses the nearest qualifying 2025 PM station. The
        comparison median covers the eight counties reporting PM that year. Water uses the nearest station
        at any date. Tracts use simplified boundaries. The local badge prioritizes five active cleanups
        within 5 km, a high pollution percentile, ozone, proximity to water or lower PM.
      </p>
      <p>
        The playful spot grade starts at 65 and uses county projections. A scored tract adds (50 − burden
        percentile) / 10 points. Each fractional reduction from the mean annual regional baseline adds up to
        35 points for PM and 20 for NO₂. Fractional oxygen gains add 25 times the gain, and fractional
        active-site reductions add 20 times the reduction. Scores are bounded to 0–100. A starts at 85, B at
        70 and C at 55. No individual health or safety inference is intended.
      </p>
      <h3>Search &amp; privacy</h3>
      <p>
        Local suggestions and pin selection run in your browser. Map and imagery providers receive requests
        for the area in view. Only confirmed online searches pass through Cloudflare to OpenStreetMap
        Nominatim. Public places only. Search results can be reused in memory for ten minutes. Shared
        coordinates are visible to anyone with the link.
      </p>
      <p>
        Cloudflare Web Analytics measures public page views and speed. It defaults on for US connections and
        off elsewhere. Global Privacy Control and Do Not Track keep it off. Searches and pins stay out of
        analytics. Hosting statistics still count requests.{' '}
        <a href="/methodology/#privacy">Privacy details</a>
      </p>
      <p>
        <AnalyticsSwitch /> <span data-privacy-status="" role="status" />
      </p>
      <h3>Source register</h3>
      {d.sources.map((source) => (
        <details key={source.file}>
          <summary>{source.source}</summary>
          <p>
            {source.version} · {source.records.toLocaleString('en-US')} records ·{' '}
            {Array.isArray(source.coverage) ? source.coverage.join(' to ') : source.coverage}
          </p>
          <p>{source.caveats}</p>
          <a href={source.requests[0].url} target="_blank" rel="noreferrer">
            Source query ↗
          </a>
        </details>
      ))}
      <a href="/data/data_manifest.json" target="_blank" rel="noreferrer">
        Full data manifest ↗
      </a>
      <p>
        NASA GIBS imagery is independent of CMR aerosol metadata. Five intersecting granule records were
        retrieved for selected dates. Clouds and swath gaps can obscure the surface. Aerosol is a column
        measure, not a ground reading.
      </p>
      <button className="text-button" onClick={close}>
        <ArrowLeft size={15} />
        Back to atlas
      </button>
    </div>
  )
}
