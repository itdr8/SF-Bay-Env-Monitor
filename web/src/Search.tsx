import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Search, MapPin, X, FolderOpen } from 'lucide-react'
import { landmarks, type Data, type Place, type Site } from './data'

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
  const [text, type] = useState('')
  const [open, show] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const entries = [...landmarks, ...d.places]
  useEffect(() => {
    const f = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) dismiss()
    }
    document.addEventListener('pointerdown', f)
    return () => document.removeEventListener('pointerdown', f)
  }, [])
  function dismiss() {
    type('')
    show(false)
  }
  function select(p: Place) {
    dismiss()
    go(p)
    ;(document.activeElement as HTMLElement)?.blur()
  }
  function file(s: Site) {
    dismiss()
    openSite(s)
    ;(document.activeElement as HTMLElement)?.blur()
  }
  const query = normalized(text)
  const matches = query ? entries.filter((p) => normalized(p.name).includes(query)).slice(0, 6) : []
  const localFiles =
    query.length >= 3
      ? d.sites
          .filter((s) => siteId(s).toLowerCase().includes(query) || normalized(s.name).includes(query))
          .sort((a, b) => Number(normalized(b.name) === query) - Number(normalized(a.name) === query))
          .slice(0, 4)
      : []

  function submit() {
    show(true)
    if (!query) return
    const place = entries.find((p) => normalized(p.name) === query)
    if (place) return select(place)
    if (query.length < 3) return
    const exact = d.sites.filter(
      (s) =>
        siteId(s).toLowerCase() === query || s.id.toLowerCase() === query || normalized(s.name) === query,
    )
    if (exact.length === 1) file(exact[0])
  }
  return (
    <div ref={wrap} className="finder">
      <form
        className="search paper"
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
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
            show(true)
          }}
        />
        {text && (
          <button
            aria-label="Clear search"
            type="button"
            onClick={() => {
              type('')
            }}
          >
            <X size={16} />
          </button>
        )}
        <button aria-label="Find location" className="find" type="submit" onClick={() => show(true)}>
          <ArrowUpRight />
        </button>
      </form>
      {open && (
        <div className="suggestions paper">
          {!query ? (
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
              {!matches.length && !localFiles.length && (
                <p role="status">
                  No local match. Try a city, ZIP code or site ID, or select a point on the map.
                </p>
              )}
            </>
          )}
          <div className="note">
            Search uses the included place and site records. Your search text stays in this tab.
          </div>
        </div>
      )}
    </div>
  )
}
