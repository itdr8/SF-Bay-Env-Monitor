import { createRoot } from 'react-dom/client'
import { useEffect, useState, useMemo } from 'react'
import {
  ArrowLeftRight,
  FolderOpen,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  MapPin,
  Moon,
  Mountain,
  Pause,
  Play,
  Satellite,
  SlidersHorizontal,
  Sun,
  Waves,
  Wind,
  X,
  LibraryBig,
  Newspaper,
  ShieldCheck,
} from 'lucide-react'
import {
  landmarks,
  measuredDays,
  minDays,
  county,
  groups,
  info,
  load,
  palette,
  scales,
  years,
  zero,
  type Data,
  type Site,
  type Lever,
  type Pin,
  type Pos,
  type Pillar,
  type Metric,
  type Mode,
} from './data'
import MapView, { type Camera, type Lens } from './Map'
import Finder from './Search'
import { Compare, Overview, Passport, Simulator, Sources, Stories, stories, type Settings } from './Panels'
import './style.css'
import { SiteFiles, FileLegend } from './SiteFiles'
import { useWaterways } from './Waterways'
import { defaults, filterSites, indexSites, siteById, siteId, type Criteria } from './siteData'

function safeDate(y: number, date: string) {
  const year = Math.min(2025, y)
  return year + (year % 4 !== 0 && date.endsWith('02-29') ? '-02-28' : date.slice(4))
}
const nav = [
  ['Explore', Compass],
  ['Files', FolderOpen],
  ['Compare', ArrowLeftRight],
  ['Simulator', SlidersHorizontal],
  ['Stories', BookOpen],
] as const
const layers = [
  ['Air', Wind],
  ['Land', Mountain],
  ['Water', Waves],
] as const
function Timeline({
  snapshot,
  y,
  change,
  playing,
  toggle,
}: {
  snapshot: boolean
  y: number
  change: (n: number) => void
  playing: boolean
  toggle: () => void
}) {
  const pct = (y - 2016) / 0.15 + '%'
  return (
    <div className="timeline paper">
      <button className="play" aria-label={playing ? 'Pause timeline' : 'Play timeline'} onClick={toggle}>
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </button>
      <div className="date-block">
        <b>{y}</b>
        <span className={y > 2025 ? 'future' : ''}>
          {snapshot ? 'Snapshot' : y > 2025 ? 'Scenario' : 'Observed'}
        </span>
      </div>
      <div className="ruler">
        <div className="track">
          <div style={{ width: pct }} />
          <i style={{ left: pct }} />
        </div>
        <input
          type="range"
          aria-label="Year"
          min="2016"
          max="2031"
          value={y}
          onChange={(e) => change(+e.target.value)}
        />
        {years.map((n) => (
          <button
            key={n}
            className={'tick ' + (n === y ? 'now ' : '') + (n > 2025 ? 'future' : '')}
            style={{ left: (n - 2016) / 0.15 + '%' }}
            onClick={() => change(n)}
          >
            <i />
            {n}
          </button>
        ))}
        {[
          [2018, 'Camp Fire'],
          [2020, 'Lockdown & fires'],
          [2026, 'Scenarios begin'],
        ].map(([year, name]) => (
          <button
            key={year}
            aria-label={String(name)}
            className={'event e' + year}
            style={{ left: (Number(year) - 2016) / 0.15 + '%' }}
            onClick={() => change(+year)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}
function Legend({ d, k, pillar, y }: { d: Data; k: Metric; pillar: Pillar; y: number }) {
  const land = pillar === 'Land'
  return (
    <div className="legend paper">
      <div>
        <b>{info[k][0]}</b> <span>{info[k][1]}</span>
      </div>
      <div className="scale">
        {palette(k).map((color) => (
          <i key={color} style={{ background: color }} />
        ))}
      </div>
      <div className="scale-numbers">
        {scales[k].map((n) => (
          <span key={n}>{n}</span>
        ))}
      </div>
      <div className="legend-key">
        {land ? (
          <>
            {k !== 'certified' && (
              <span>
                <i style={{ background: '#a04732' }} />
                Active
              </span>
            )}
            {k !== 'active' && (
              <span>
                <i style={{ background: '#176153' }} />
                Certified
              </span>
            )}
            {(k === 'pct' || k === 'pollution') && (
              <span>
                <i style={{ background: '#76558d' }} />
                Waste
              </span>
            )}
          </>
        ) : y > 2025 ? (
          'County scenarios only'
        ) : (
          <span>
            <i />
            {pillar === 'Air' ? 'EPA monitor' : 'Water station'}
          </span>
        )}
        {!land && (
          <span>
            <i className="square" />
            No data
          </span>
        )}
      </div>
      {pillar === 'Air' &&
        y <= 2025 &&
        d.air.some((a) => a.years[y]?.[k] != null && measuredDays(a.years[y], k) < minDays(k)) && (
          <div className="partial-key">◯ Partial · &lt;{minDays(k)} days</div>
        )}
    </div>
  )
}
function App({ d }: { d: Data }) {
  const [dark, theme] = useState(false)
  const [mode, view] = useState<Mode>('Explore')
  const [y, year] = useState(2025)
  const [playing, play] = useState(false)
  const [k, setK] = useState<Metric>('pm')
  const pillar = (Object.keys(groups) as Pillar[]).find((p) => groups[p].includes(k))!
  const [c, setC] = useState('bay')
  const [cam, fly] = useState<Camera>({})
  const [pin, setPin] = useState<Pin>()
  const [l, setL] = useState<Lever>(zero)
  const [story, setStory] = useState(-1)
  const [message, tell] = useState('')
  const [fold, foldUp] = useState(false)
  const [lens, adjust] = useState<Lens>({ on: false, index: 0, opacity: 82, date: '2025-09-09' })
  const [lensOpen, edit] = useState(false)
  const [mini, expand] = useState(false)
  const [mobileTab, tab] = useState(false)
  const [hint, hints] = useState(true)
  const [query, filter] = useState<Criteria>(defaults)
  const [selected, focusFile] = useState<Site>()
  const inFiles = mode === 'Files'
  const waterPos = inFiles ? selected?.pos : mode === 'Explore' || mode === 'Simulator' ? pin?.pos : undefined
  const water = useWaterways(waterPos, (pos) => fly({ pos, files: inFiles, zoom: 13.5 }))
  const fileRows = useMemo(() => (inFiles ? indexSites(d.sites, pin) : []), [d, pin, inFiles])
  const results = useMemo(() => filterSites(fileRows, query), [fileRows, query])
  function browse(center?: Pin, area = 'bay', site?: Site) {
    navigate('Files')
    setK('pct')
    setPin(center)
    setC(center?.c ?? area)
    filter({ ...defaults, area: center ? 'bay' : area })
    focusFile(site)
    fly(
      site
        ? { pos: site.pos, zoom: 14, files: true }
        : center
          ? { pos: center.pos, km: 5, files: true }
          : { c: area, files: true },
    )
    hints(false)
  }
  function openFile(s: Site) {
    if (!inFiles) {
      browse(undefined, 'bay', s)
      return
    }
    foldUp(false)
    focusFile(s)
    fly({ pos: s.pos, zoom: 14, files: true })
  }
  function fileOverview() {
    focusFile(undefined)
    fly(pin ? { pos: pin.pos, km: query.radius, files: true } : { c: query.area, files: true })
  }
  function patchFiles(patch: Partial<Criteria>) {
    filter((prev) => ({ ...prev, ...patch }))
    focusFile(undefined)
    if (pin && patch.radius && !selected) fly({ pos: pin.pos, km: patch.radius, files: true })
    else if (patch.area && (!pin || selected)) {
      setC(patch.area)
      fly({ c: patch.area, files: true })
    }
  }
  function leaveFiles() {
    navigate('Explore')
    fly(pin ? { pos: pin.pos, zoom: 11.7 } : { c })
  }
  function clearLocation() {
    setPin(undefined)
    setC('bay')
    filter((q) => ({ ...q, area: 'bay' }))
    fly({ c: 'bay', files: true })
  }
  function navTo(m: Mode) {
    if (m === 'Files') {
      if (inFiles) {
        fileOverview()
        foldUp(false)
      } else browse(pin, c)
      return
    }
    if (inFiles) leaveFiles()
    navigate(m)
  }
  useEffect(() => {
    document.querySelector('.drawer')?.scrollTo(0, 0)
  }, [mode, pin, mobileTab])
  function change(n: number) {
    play(false)
    year(n)
    adjust((t) => ({ ...t, date: safeDate(n, t.date) }))
  }
  function navigate(m: Mode) {
    play(false)
    view(m)
    foldUp(false)
    edit(false)
    tab(false)
    if (m === 'Simulator') {
      year(2031)
      if (!['pm', 'no2', 'high', 'peak', 'active', 'do'].includes(k)) setK('pm')
    }
    if (m === 'Stories') setStory(-1)
  }
  function region(id: string) {
    setC(id)
    setPin(undefined)
    fly({ c: id })
    history.replaceState(null, '', location.pathname)
  }
  function home() {
    navigate('Explore')
    region('bay')
    hints(true)
    expand(false)
  }
  function place(pos: Pos, name?: string, source?: string, detail?: string, near = inFiles) {
    const code = county(d, pos)
    if (!code) {
      tell('Choose a point inside the nine Bay Area counties.')
      return
    }
    const clean: Pos = [+pos[0].toFixed(6), +pos[1].toFixed(6)]
    const label = name || d.atlas.regions[code].name + ' County pin'
    const item = { name: label, pos: clean, c: code, source, detail }
    tell('')
    if (near) {
      browse(item)
      return
    }
    setC(code)
    setPin(item)
    fly({ pos: clean, zoom: 11.7 })
    navigate('Explore')
    hints(false)
    expand(true)
  }
  function showStory(i: number) {
    const story = stories[i]
    setStory(i)
    setPin(undefined)
    setC(story.c)
    setK(story.k)
    change(story.year)
    fly({ pos: [...story.pos], zoom: story.zoom })
    history.replaceState(null, '', location.pathname)
    edit(false)
    adjust({ on: i === 1, index: 0, opacity: 90, date: i === 1 ? '2018-11-09' : story.year + '-09-09' })
  }
  useEffect(() => {
    function restore(query: URLSearchParams) {
      const area = query.get('county') ?? 'bay'
      if (!Object.hasOwn(d.atlas.regions, area)) {
        tell('Choose one of the nine Bay Area counties.')
        return
      }
      if (query.has('sites')) {
        browse(undefined, area)
        if (query.get('status') === 'active') filter({ ...defaults, area, group: 'Active' })
        return
      }
      if (query.has('county')) {
        navigate('Explore')
        region(area)
        expand(true)
        hints(false)
        metric(query.get('layer') === 'water' ? 'do' : query.get('layer') === 'land' ? 'pct' : 'pm')
        change(2025)
        return
      }
      if (query.has('site')) {
        const s = siteById(d.sites, query.get('site')!)
        if (s) browse(undefined, 'bay', s)
        else tell('Site record unavailable in this snapshot.')
        return
      }
      if (!query.get('lat') || !query.get('lng')) return
      const pos: Pos = [Number(query.get('lng')), Number(query.get('lat'))]
      if (pos.every(Number.isFinite))
        place(
          pos,
          landmarks.find((p) => p.pos.join() === pos.join())?.name ||
            query.get('q')?.slice(0, 150) ||
            undefined,
        )
    }
    restore(initialSpot)
    const handle = () => restore(takeSpot())
    window.addEventListener('hashchange', handle)
    return () => window.removeEventListener('hashchange', handle)
  }, [])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => tell(''), 3500)
    return () => clearTimeout(timer)
  }, [message])
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      if (y === 2031) play(false)
      else {
        year(y + 1)
        adjust((t) => ({ ...t, date: safeDate(y + 1, t.date) }))
      }
    }, 1450)
    return () => clearTimeout(timer)
  }, [y, playing])
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (lensOpen) edit(false)
      else if (inFiles) {
        if (selected) fileOverview()
        else leaveFiles()
      } else if (mode !== 'Explore') navigate('Explore')
      else if (pin) home()
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  function metric(m: Metric) {
    setK(m)
  }
  function update(v: Lever) {
    const idx = l.findIndex((n, i) => n !== v[i])
    setL(v)
    change(2031)
    if (idx === 2 && k !== 'active') setK('do')
    else if (idx === 0 && k !== 'pm') setK('no2')
    else if (idx === 1 && k !== 'high') setK('peak')
  }
  const settings: Settings = { d, c, y, k, l, pillar, change, metric, region }
  const close = () => navigate('Explore'),
    simulate = () => navigate('Simulator'),
    compare = () => navigate('Compare')
  const passport = pin && (
    <Passport
      waterLayer={water}
      nearby={() => browse(pin)}
      pin={pin}
      key={pin.pos.join()}
      s={settings}
      close={home}
      simulate={simulate}
      compare={compare}
    />
  )
  const isMini = !mini && mode === 'Explore' && !pin
  const setLayer = (p: Pillar) => {
    metric(groups[p][0])
    edit(false)
    foldUp(false)
    if (mode === 'Stories' || mode === 'Sources' || mode === 'Compare' || inFiles) navigate('Explore')
    if (inFiles) fly({ c })
    if (pin && (mode === 'Explore' || inFiles)) {
      setPin(undefined)
      history.replaceState(null, '', location.pathname)
    }
  }
  return (
    <div
      className={
        'app ' +
        (dark ? 'dark ' : '') +
        (isMini ? 'mini ' : '') +
        (fold ? 'fold ' : '') +
        (pin ? 'pinned ' : '') +
        mode.toLowerCase()
      }
    >
      <header>
        <button
          className="brand"
          onClick={() => {
            home()
            change(2025)
            setK('pm')
            setL(zero)
            adjust({ ...lens, on: false })
          }}
        >
          <img src="/mark.svg" alt="" />
          <span>
            Bay Area <em>Atlas</em>
          </span>
        </button>
        <nav>
          {nav.map(([name, Icon]) => (
            <button key={name} aria-pressed={mode === name} onClick={() => navTo(name)}>
              <Icon />
              {name === 'Files' ? 'Site files' : name}
            </button>
          ))}
        </nav>
        <div className="utilities">
          <a className="reports-link" href="/counties/" aria-label="County reports" title="County reports">
            <Newspaper />
            <span>Reports</span>
          </a>
          <button aria-label="Methodology and sources" onClick={() => navTo('Sources')}>
            <LibraryBig />
            <span>Sources</span>
          </button>
          <button type="button" data-privacy-settings="" aria-label="Privacy choices" title="Privacy choices">
            <ShieldCheck />
          </button>
          <button
            className="theme"
            aria-label={dark ? 'Light atlas' : 'Dark atlas'}
            title={dark ? 'Light atlas' : 'Dark atlas'}
            onClick={() => theme(!dark)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      <main>
        <MapView
          {...settings}
          cam={cam}
          pin={pin}
          lens={lens}
          dark={dark}
          onPin={place}
          home={home}
          onSite={openFile}
          entries={inFiles ? results.hits : undefined}
          selected={inFiles ? selected : undefined}
          radius={inFiles && pin ? query.radius : undefined}
          water={water.shown ? water.data?.map : undefined}
          waterPos={waterPos}
        />
        <Finder d={d} openSite={(s) => browse(undefined, 'bay', s)} go={(p) => place(p.pos, p.name)} />
        <div className="layer-wrap">
          <div className="layers paper">
            {layers.map(([name, Icon]) => (
              <button key={name} aria-pressed={pillar === name} onClick={() => setLayer(name)}>
                <Icon />
                {name}
              </button>
            ))}
            <i />
            <button
              aria-label="NASA satellite"
              aria-pressed={lens.on}
              onClick={() => {
                if (!lens.on) {
                  adjust({ ...lens, on: true, date: Math.min(y, 2025) + '-09-09' })
                  edit(true)
                } else if (lensOpen) {
                  edit(false)
                  adjust({ ...lens, on: false })
                } else edit(true)
              }}
            >
              <Satellite />
              Satellite
            </button>
          </div>
          {lensOpen && (
            <div className="lens paper">
              <div className="flex items-center justify-between">
                <b>NASA GIBS · Terra</b>
                <button aria-label="Hide satellite controls" onClick={() => edit(false)}>
                  <X size={16} />
                </button>
              </div>
              <select
                aria-label="Satellite layer"
                value={lens.index}
                onChange={(e) => adjust({ ...lens, index: +e.target.value })}
              >
                {d.imagery.map((item, i) => (
                  <option value={i} key={i}>
                    {item.name}
                  </option>
                ))}
              </select>
              <label>
                Image date
                <input
                  type="date"
                  min="2016-01-01"
                  max="2025-12-31"
                  value={lens.date}
                  onChange={(e) => {
                    if (e.target.validity.valid && e.target.value) {
                      adjust({ ...lens, date: e.target.value })
                      year(+e.target.value.slice(0, 4))
                      play(false)
                    }
                  }}
                />
              </label>
              <label>
                Opacity · {lens.opacity}%
                <input
                  aria-label="Satellite opacity"
                  type="range"
                  value={lens.opacity}
                  onChange={(e) => adjust({ ...lens, opacity: +e.target.value })}
                />
              </label>
              <p className="note">
                {y > 2025 ? 'Historical imagery only. ' : ''}Clouds and orbit gaps vary.{' '}
                {d.satellite.filter((g) => g.start.startsWith(lens.date)).length || ''}
                {d.satellite.some((g) => g.start.startsWith(lens.date))
                  ? ' overlapping aerosol granule(s) in this extract.'
                  : ''}
              </p>
              <button
                className="text-button"
                onClick={() => {
                  edit(false)
                  adjust({ ...lens, on: false })
                }}
              >
                Turn satellite off
                <X size={14} />
              </button>
            </div>
          )}
          {lens.on && !lensOpen && (
            <button className="image-date paper" onClick={() => edit(true)}>
              NASA · {d.imagery[lens.index].name} · {lens.date}
              <ChevronDown size={14} />
            </button>
          )}
        </div>
        <aside className="drawer paper" aria-label="Atlas details">
          <button
            className="handle"
            aria-label="Toggle details"
            onClick={() => {
              if (mode === 'Explore' && !pin) expand(!mini)
              else foldUp(!fold)
            }}
          >
            <i />
          </button>
          <button
            className="collapse"
            aria-label={fold ? 'Expand panel' : 'Collapse panel'}
            onClick={() => foldUp(!fold)}
          >
            {fold ? <ChevronDown /> : <ChevronUp />}
          </button>
          {fold ? (
            <button className="fold-name" onClick={() => foldUp(false)}>
              {inFiles
                ? (selected?.name ?? 'Site files')
                : (pin?.name ?? (mode === 'Explore' ? d.atlas.regions[c].name : mode))}
            </button>
          ) : inFiles ? (
            <SiteFiles
              waterLayer={water}
              d={d}
              q={query}
              results={results}
              pin={pin}
              selected={selected}
              close={leaveFiles}
              open={openFile}
              back={fileOverview}
              clearLocation={clearLocation}
              update={patchFiles}
              passport={(s) => place(s.pos, s.name, 'DTSC', siteId(s) + ' · ' + s.status, false)}
            />
          ) : mode === 'Simulator' ? (
            <>
              {pin && (
                <button className="mobile-tab" onClick={() => tab(!mobileTab)}>
                  {mobileTab ? 'Show simulator' : 'Eco Passport · ' + pin.name}
                </button>
              )}
              <div className={mobileTab ? 'mobile-hidden' : ''}>
                <Simulator s={settings} update={update} close={close} />
              </div>
              {mobileTab && passport}
            </>
          ) : mode === 'Compare' ? (
            <Compare s={settings} pin={pin} close={close} />
          ) : mode === 'Sources' ? (
            <Sources d={d} close={close} />
          ) : mode === 'Stories' ? (
            <Stories index={story} choose={showStory} close={close} />
          ) : (
            (passport ?? (
              <Overview s={settings} simulate={simulate} files={() => browse(undefined, c)}>
                <details className="guide-toggle">
                  <summary>About Bay Area Atlas</summary>
                  <div ref={attachGuide} />
                </details>
              </Overview>
            ))
          )}
        </aside>
        {mode === 'Simulator' && pin && (
          <aside className="second paper">
            <Passport
              waterLayer={water}
              nearby={() => browse(pin)}
              pin={pin}
              s={settings}
              compact
              close={() => {
                region('bay')
              }}
              simulate={simulate}
              compare={compare}
            />
          </aside>
        )}
        {inFiles ? (
          <FileLegend count={results.hits.length} />
        ) : (
          !(mode === 'Simulator' && pin) && <Legend d={d} k={k} pillar={pillar} y={y} />
        )}
        {mode === 'Explore' && hint && !pin && (
          <button
            className="hint paper"
            onClick={() => {
              document.querySelector<HTMLInputElement>('.search input')?.focus()
              hints(false)
            }}
          >
            <MapPin size={15} />
            Drop a pin for an Eco Passport
          </button>
        )}
        {message && (
          <button role="status" className="notice paper" onClick={() => tell('')}>
            {message}
          </button>
        )}
        {!inFiles && (
          <Timeline
            snapshot={pillar === 'Land' && (k !== 'active' || y <= 2026)}
            y={y}
            change={change}
            playing={playing}
            toggle={() => {
              if (!playing && y === 2031) change(2016)
              play(!playing)
            }}
          />
        )}
        <div className="attribution">
          <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
            OpenFreeMap
          </a>{' '}
          ·{' '}
          <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">
            OpenMapTiles
          </a>{' '}
          ·{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap contributors
          </a>{' '}
          ·{' '}
          <a
            href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md"
            target="_blank"
            rel="noreferrer"
          >
            Terrain
          </a>
          {lens.on ? ' · NASA GIBS' : ''}
          {water.shown && (
            <>
              {' '}
              · <a href="/methodology/#waterways">SFEI CARI</a>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
// Keep the HTML guide readable during startup, then reuse it in the map drawer.
const guide = document.getElementById('atlas-guide')!
function attachGuide(node: HTMLDivElement | null) {
  if (node) node.replaceChildren(guide)
}
function takeSpot() {
  // Preserve the fact that a URL carried parameters, never their values.
  if (location.search || location.hash) document.documentElement.dataset.privateEntry = ''
  const legacy = new URLSearchParams(location.search)
  const hash = new URLSearchParams(location.hash.slice(1))
  const query = ['lat', 'site', 'sites', 'county'].some((key) => hash.has(key)) ? hash : legacy
  if (['site', 'sites', 'lat', 'lng', 'county'].some((key) => query.has(key)) || legacy.has('q'))
    history.replaceState(null, '', location.pathname)
  return query
}
const initialSpot = takeSpot()
load()
  .then((d) => createRoot(document.getElementById('root')!).render(<App d={d} />))
  .catch(() => {
    const status = document.getElementById('atlas-status')!
    const retry = document.createElement('a')
    retry.href = '/'
    retry.textContent = 'Try again'
    retry.onclick = (event) => {
      event.preventDefault()
      location.reload()
    }
    status.replaceChildren('The atlas data could not load. ', retry)
  })
