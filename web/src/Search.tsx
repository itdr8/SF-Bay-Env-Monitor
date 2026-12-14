import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Search, MapPin, X, LoaderCircle } from 'lucide-react'
import { county, landmarks, type Data, type Place, type Pos } from './data'

const cache = new Map<string, Place[]>()
let last = 0
const normalized = (q: string) => q.trim().replace(/\s+/g, ' ').toLowerCase()
export default function Finder({ d, go }: { d: Data; go: (p: Place) => void }) {
  const [text, type] = useState('')
  const [open, show] = useState(false)
  const [results, set] = useState<Place[]>()
  const [query, update] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const wrap = useRef<HTMLDivElement>(null)
  const controller = useRef<AbortController | null>(null)
  const entries = [...landmarks, ...d.places]
  useEffect(() => {
    const f = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) show(false)
    }
    document.addEventListener('pointerdown', f)
    return () => {
      document.removeEventListener('pointerdown', f)
      controller.current?.abort()
    }
  }, [])
  useEffect(() => {
    const id = setTimeout(() => update(normalized(text)), 180)
    return () => clearTimeout(id)
  }, [text])
  function clear() {
    controller.current?.abort()
    set(undefined)
    warn('')
    wait(false)
  }
  function select(p: Place) {
    clear()
    show(false)
    type('')
    go(p)
    ;(document.activeElement as HTMLElement)?.blur()
  }
  async function submit() {
    const q = normalized(text)
    if (!q || busy) return
    show(true)
    const local = entries.find((p) => normalized(p.name) === q)
    if (local) {
      select(local)
      return
    }
    if (cache.has(q)) {
      const a = cache.get(q)!
      if (a.length === 1) select(a[0])
      else set(a)
      return
    }
    if (Date.now() - last < 1250) {
      warn('Please wait a moment between searches.')
      return
    }
    last = Date.now()
    warn('')
    wait(true)
    const req = new AbortController()
    controller.current = req
    try {
      const params = new URLSearchParams({
        format: 'jsonv2',
        q: text.trim(),
        countrycodes: 'us',
        bounded: '1',
        viewbox: '-123.57,38.9,-121.10,36.8',
        limit: '8',
      })
      const response = await fetch(
        (import.meta.env.VITE_GEOCODER_URL || 'https://nominatim.openstreetmap.org/search') + '?' + params,
        { signal: AbortSignal.any([req.signal, AbortSignal.timeout(12000)]) },
      )
      if (!response.ok) throw Error('unavailable')
      const places: Place[] = []
      for (const row of await response.json()) {
        const pos: Pos = [Number(row.lon), Number(row.lat)],
          c = county(d, pos)
        if (c && !places.some((p) => p.pos.join() === pos.join()))
          places.push({ name: row.display_name.split(', ').slice(0, 3).join(', '), pos, c })
      }
      if (req.signal.aborted) return
      cache.set(q, places)
      if (places.length === 1) select(places[0])
      else set(places)
    } catch {
      if (!req.signal.aborted) warn('Address search is unavailable. Try a city, ZIP, landmark or map pin.')
    } finally {
      if (!req.signal.aborted) wait(false)
    }
  }
  const matches =
    results ??
    (query && normalized(text) === query
      ? entries.filter((p) => normalized(p.name).includes(query)).slice(0, 6)
      : [])
  return (
    <div ref={wrap} className="finder">
      <form
        className="search paper"
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Search size={19} />
        <input
          aria-label="Search the Bay Area"
          placeholder="Search address, city or ZIP"
          value={text}
          autoComplete="off"
          maxLength={180}
          onFocus={() => show(true)}
          onClick={() => show(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') show(false)
          }}
          onChange={(e) => {
            type(e.target.value)
            clear()
            show(true)
          }}
        />
        {text && (
          <button
            aria-label="Clear search"
            type="button"
            onClick={() => {
              type('')
              clear()
            }}
          >
            <X size={16} />
          </button>
        )}
        <button aria-label="Find location" className="find" type="submit" onClick={() => show(true)}>
          {busy ? <LoaderCircle className="animate-spin" /> : <ArrowUpRight />}
        </button>
      </form>
      {open && (
        <div className="suggestions paper">
          {error && <p role="alert">{error}</p>}
          {!text ? (
            <>
              <div className="eyebrow">Try a landmark</div>
              <div className="chips">
                {landmarks.map((p) => (
                  <button key={p.name} onClick={() => select(p)}>
                    {p.name}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              {matches.map((p, i) => (
                <button className="result" key={i} onClick={() => select(p)}>
                  <MapPin size={14} />
                  {p.name}
                </button>
              ))}
              {results?.length === 0 && <p>No match inside the nine counties. Add a city or ZIP.</p>}
              {!results && (
                <button className="result accent" onClick={submit}>
                  <Search size={15} />
                  {busy ? 'Searching…' : 'Search full address or neighborhood'}
                </button>
              )}
            </>
          )}
          <div className="note">
            Drop a pin anywhere in the nine counties. Submitted address searches go to OpenStreetMap
            Nominatim.
          </div>
        </div>
      )}
    </div>
  )
}
