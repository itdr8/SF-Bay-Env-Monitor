import { useEffect, useState } from 'react'
import { Waves, Map as MapIcon, ArrowUpRight } from 'lucide-react'
import type { Pos } from './data'
import { approximate, cellPath, localWaters, waterName, waterYear, type Waters } from './waters'
import './waterways.css'

type Result = { pos: Pos; data?: Waters }
export function useWaterways(pos: Pos | undefined, center: (p: Pos) => void) {
  const [result, set] = useState<Result>()
  const [shown, show] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    show(false)
    set(undefined)
    if (!pos) return
    const controller = new AbortController()
    fetch(cellPath(pos), { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then((res) => {
        if (!res.ok) throw Error('Water inventory unavailable')
        return res.json()
      })
      .then((tile) => {
        if (!controller.signal.aborted) set({ pos, data: localWaters(pos, tile) })
      })
      .catch(() => {
        if (!controller.signal.aborted) set({ pos })
      })
    return () => controller.abort()
  }, [pos, attempt])
  const current = result?.pos === pos ? result : undefined
  return {
    data: current?.data,
    failed: !!current && !current.data,
    shown: !!current?.data && shown,
    retry: () => retry((n) => n + 1),
    toggle: () => {
      if (!shown && pos) center(pos)
      show(!shown)
    },
  }
}
export type WaterLayer = ReturnType<typeof useWaterways>
export function Waterways({ layer }: { layer: WaterLayer }) {
  const { data, failed, shown, toggle, retry } = layer
  return (
    <section className="waterways" aria-label="Nearby streams and wetlands">
      <h3>
        <Waves size={17} /> Streams & wetlands <span>1 km</span>
      </h3>
      <div aria-live="polite">
        {failed ? (
          <p>
            Map inventory unavailable. <button onClick={retry}>Try again</button>
          </p>
        ) : !data ? (
          <p>Looking up mapped water features…</p>
        ) : !data.nearest.length ? (
          <p>No mapped features found within 1 km. Some channels may be missing.</p>
        ) : (
          <ul>
            {data.nearest.map((m) => (
              <li key={m.kind + m.id} data-kind={m.kind}>
                <b>{waterName(m)}</b>
                <span>{approximate(m.km)}</span>
                <small>
                  {m.label}
                  {waterYear(m)}
                </small>
              </li>
            ))}
          </ul>
        )}
      </div>
      {!!data?.nearest.length && (
        <button className="water-toggle" aria-pressed={shown} onClick={toggle}>
          <MapIcon size={15} />
          {shown ? 'Hide water features' : 'Show water features'}
        </button>
      )}
      <p>
        Nearest by type, measured to mapped lines or areas. This cannot establish water flow or contamination.
      </p>
      <a href="https://ecoatlas.org/developers/" target="_blank" rel="noreferrer">
        SFEI · EcoAtlas CARI 3.3 <ArrowUpRight size={13} />
      </a>
    </section>
  )
}
