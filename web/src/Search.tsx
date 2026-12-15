import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Search, MapPin, X, LoaderCircle, FolderOpen } from 'lucide-react'
import { county, landmarks, type Data, type Place, type Pos, type Site } from './data'

import { title, siteId } from './siteData'

const normalized = (q: string) => q.trim().replace(/\s+/g, ' ').toLowerCase()
export default function Finder({
  d,
  go,
  openSite,
}: {
  d: Data
  go: (p: Place) => void
  openSite: (s: Site) => void
}) {
  const [confirm, prompt] = useState(false)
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
      if (!wrap.current?.contains(e.target as Node)) dismiss()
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
  function dismiss() {
    clear()
    type('')
    show(false)
  }
  function clear() {
    prompt(false)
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
  function file(s: Site) {
    dismiss()
    openSite(s)
    ;(document.activeElement as HTMLElement)?.blur()
  }
  async function submit(consent = false) {
    const q = normalized(text)
    if (!q || busy) return
    show(true)
    const local = entries.find((p) => normalized(p.name) === q)
    if (local) {
      select(local)
      return
    }
    if (!consent && q.length >= 3) {
      const exact = d.sites.filter(
        (s) => siteId(s).toLowerCase() === q || s.id.toLowerCase() === q || normalized(s.name) === q,
      )
      if (exact.length === 1) {
        file(exact[0])
        return
      }
      if (exact.length > 1) {
        update(q)
        warn('Multiple local site files match. Choose one below.')
        return
      }
    }
    if (!consent) {
      prompt(true)
      return
    }
    prompt(false)
    warn('')
    wait(true)
    const req = new AbortController()
    controller.current = req
    try {
      const response = await fetch('/api/place', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        referrerPolicy: 'origin',
        cache: 'no-store',
        body: JSON.stringify({ q: text.trim() }),
        signal: AbortSignal.any([req.signal, AbortSignal.timeout(12000)]),
      })
      if (response.status === 429) {
        if (!req.signal.aborted)
          warn('Search is busy. Try again in ' + (response.headers.get('Retry-After') || '2') + ' seconds.')
        return
      }
      if (!response.ok) throw Error('unavailable')
      const places: Place[] = []
      for (const row of await response.json()) {
        const pos: Pos = [Number(row.lon), Number(row.lat)],
          c = county(d, pos)
        if (c && !places.some((p) => p.pos.join() === pos.join()))
          places.push({ name: row.display_name.split(', ').slice(0, 3).join(', '), pos, c })
      }
      if (req.signal.aborted) return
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
  const localFiles =
    !results && query.length >= 3 && normalized(text) === query
      ? d.sites
          .filter((s) => siteId(s).toLowerCase().includes(query) || normalized(s.name).includes(query))
          .sort((a, b) => Number(normalized(b.name) === query) - Number(normalized(a.name) === query))
          .slice(0, 4)
      : []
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
          placeholder="Place, ZIP or site ID"
          spellCheck={false}
          autoCorrect="off"
          value={text}
          autoComplete="off"
          maxLength={180}
          onFocus={() => show(true)}
          onClick={() => show(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation()
              dismiss()
            }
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
          {confirm && (
            <div className="permission" role="group" aria-label="Online search">
              <p>
                Search a public place? Cloudflare forwards your search to OpenStreetMap Nominatim. Do not
                enter a home address or private information. For private locations, drop a pin.
              </p>
              <button className="result accent" onClick={() => void submit(true)}>
                Search online
              </button>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {confirm ? null : !text ? (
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
              {localFiles.length > 0 && (
                <div className="suggest-files">
                  <div className="eyebrow">Site files</div>
                  {localFiles.map((s) => (
                    <button key={s.id} className="result" onClick={() => file(s)}>
                      <FolderOpen size={15} />
                      <span>
                        {title(s.name)}
                        <small>
                          {title(s.city) || d.atlas.regions[s.c].name} · {siteId(s)}
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {results?.length === 0 && <p>No match inside the nine counties. Add a city or ZIP.</p>}
              {!results && (
                <button className="result accent" onClick={() => void submit()}>
                  <Search size={15} />
                  {busy ? 'Searching…' : 'Search a public address or neighborhood'}
                </button>
              )}
            </>
          )}
          <div className="note">
            Place and site suggestions stay in this tab. Online searches require confirmation.
          </div>
        </div>
      )}
    </div>
  )
}
