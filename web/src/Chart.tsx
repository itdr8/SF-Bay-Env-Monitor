import { useId, useState } from 'react'
import {
  stationReading,
  display,
  get,
  info,
  years,
  type Data,
  type Lever,
  type Metric,
  type Station,
} from './data'
type Props = {
  d: Data
  c: string
  y: number
  k: Metric
  l: Lever
  station?: Station
  change?: (n: number) => void
}
export default function Chart({ d, c, y, k, l, station, change }: Props) {
  const id = useId()
  const [hover, pick] = useState<number>()
  const time = station ? years.slice(0, 10) : years
  const annual = (year: number, band = 0) =>
    station ? stationReading(station.years[year], k) : get(d, c, year, k, l, band)
  const values = time
    .flatMap((n) => [annual(n), annual(n, 4), annual(n, 3)])
    .filter(Number.isFinite) as number[]
  if (!values.length) return <p className="note">No qualifying observations for this series.</p>
  const max = Math.ceil(Math.max(...values) * 1.07) || 1,
    min = Math.max(0, Math.floor(Math.min(...values) * 0.8))
  const x = (n: number) => 24 + ((n - 2016) * 256) / (time.length - 1)
  const v = (n: number) => 88 - ((n - min) * 77) / (max - min)
  const line = (list: number[], band = 0) => {
    let pen = false
    return list
      .map((n) => {
        const val = annual(n, band)
        if (val == null) {
          pen = false
          return ''
        }
        const out = (pen ? 'L' : 'M') + x(n) + ',' + v(val)
        pen = true
        return out
      })
      .join(' ')
  }
  const history = time.slice(0, 10),
    future = time.slice(annual(2025) == null ? 10 : 9)
  const band = (a: number, b: number) =>
    line(future, a) + ' ' + line([...future].reverse(), b).replace('M', 'L') + ' Z'
  const focus = hover ?? (station ? 2025 : y)
  const present = annual(focus)
  const forecast = !station && annual(2026) != null
  return (
    <div className="chart" onMouseLeave={() => pick(undefined)}>
      <svg
        viewBox="0 0 300 112"
        role="img"
        aria-label={
          info[k][2] +
          ' annual trend from 2016' +
          (forecast ? ' with 80 and 95 percent prediction bands' : '')
        }
      >
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity=".21" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[min, Math.round((max + min) / 2), max].map((t, i) => (
          <g key={i}>
            <path d={`M24,${v(t)}H284`} className="gridline" />
            <text x="0" y={v(t) + 4}>
              {t}
            </text>
          </g>
        ))}
        {history.every((n) => annual(n) != null) && (
          <path fill={`url(#${id})`} d={line(history) + ' L' + x(2025) + ',88 L24,88 Z'} />
        )}
        {forecast && (
          <>
            <path className="band" opacity=".13" d={band(3, 4)} />
            <path className="band" opacity=".22" d={band(1, 2)} />
            <path className="line forecast" d={line(future)} />
          </>
        )}
        <path className="line" d={line(history)} />
        {history.map(
          (n) =>
            annual(n) != null && (
              <circle key={n} cx={x(n)} cy={v(annual(n)!)} r="2.25" fill="currentColor" />
            ),
        )}
        {(station ? [2016, 2019, 2022, 2025] : [2016, 2020, 2025, 2031]).map((n) => (
          <text key={n} x={x(n)} textAnchor="middle" y="108">
            {n}
          </text>
        ))}
        {present != null && (
          <>
            <line
              x1={x(focus)}
              x2={x(focus)}
              y1="6"
              y2="89"
              stroke="currentColor"
              strokeDasharray="2 3"
              opacity=".5"
            />
            <circle
              cx={x(focus)}
              cy={v(present)}
              r="5"
              fill="currentColor"
              stroke="var(--paper)"
              strokeWidth="2"
            />
          </>
        )}
        {time.map((n) => (
          <rect
            key={n}
            onMouseEnter={() => pick(n)}
            onClick={() => change?.(n)}
            x={x(n) - 128 / (time.length - 1)}
            y={0}
            width={256 / (time.length - 1)}
            height="108"
            fill="transparent"
            className={change ? 'cursor-pointer' : ''}
          />
        ))}
      </svg>
      {hover && (
        <div className="chart-label">
          {hover} · {display(k, present)} {info[k][1]}
          {hover > 2025 && present != null && (
            <>
              {' '}
              · 80% {display(k, annual(hover, 1))}–{display(k, annual(hover, 2))} · 95%{' '}
              {display(k, annual(hover, 3))}–{display(k, annual(hover, 4))}
            </>
          )}
        </div>
      )}
      {!station && (
        <div className="key">
          <span>Observed</span>
          {forecast && (
            <>
              <span>Scenario</span>
              <span>80 / 95%</span>
            </>
          )}
        </div>
      )}
    </div>
  )
}
