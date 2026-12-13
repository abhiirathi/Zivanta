import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(600)
  useLayoutEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver((e) => setW(e[0].contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function niceMax(v: number): number {
  if (v <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / p
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10
  return step * p
}

export interface StackSeries {
  key: string
  label: string
  color: string
}

/** Stacked columns over time. Surface gap between segments, 4px rounded top, hover tooltip per column. */
export function StackedColumns({
  data,
  series,
  xLabel,
  yFormat,
  tipFormat,
  height = 240,
}: {
  data: { x: string; values: Record<string, number> }[]
  series: StackSeries[]
  xLabel: (x: string) => string
  yFormat: (v: number) => string
  tipFormat: (v: number) => string
  height?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const padL = 52, padR = 8, padT = 10, padB = 26
  const iw = Math.max(width - padL - padR, 10)
  const ih = height - padT - padB
  const totals = data.map((d) => series.reduce((a, s) => a + (d.values[s.key] ?? 0), 0))
  const max = niceMax(Math.max(...totals, 0))
  const band = iw / Math.max(data.length, 1)
  const bw = Math.min(24, Math.max(band * 0.62, 2))
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max)
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(Math.floor(iw / 64), 1)))
  const y = (v: number) => padT + ih - (v / max) * ih

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <svg className="chart" width={width} height={height} role="img" aria-label="Column chart">
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={padL} x2={width - padR} y1={y(t)} y2={y(t)} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" className="num">{yFormat(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = padL + band * i + band / 2
          let acc = 0
          const segs = series
            .map((s) => ({ s, v: d.values[s.key] ?? 0 }))
            .filter((x) => x.v > 0)
          return (
            <g key={d.x} opacity={hover === null || hover === i ? 1 : 0.45}>
              {segs.map(({ s, v }, si) => {
                const y0 = y(acc)
                acc += v
                const y1 = y(acc)
                const top = si === segs.length - 1
                const gap = si > 0 ? 2 : 0
                const h = Math.max(y0 - y1 - gap, 1)
                const yy = y1
                const r = top ? Math.min(4, h / 2, bw / 2) : 0
                return (
                  <path
                    key={s.key}
                    fill={s.color}
                    d={`M${cx - bw / 2},${yy + h} V${yy + r} Q${cx - bw / 2},${yy} ${cx - bw / 2 + r},${yy} H${cx + bw / 2 - r} Q${cx + bw / 2},${yy} ${cx + bw / 2},${yy + r} V${yy + h} Z`}
                  />
                )
              })}
              {i % labelEvery === 0 && (
                <text x={cx} y={height - 8} textAnchor="middle">{xLabel(d.x)}</text>
              )}
              <rect
                x={padL + band * i}
                y={padT}
                width={band}
                height={ih}
                fill="transparent"
                tabIndex={0}
                aria-label={`${xLabel(d.x)}: ${series.map((s) => `${s.label} ${tipFormat(d.values[s.key] ?? 0)}`).join(', ')}`}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              />
            </g>
          )
        })}
        <line x1={padL} x2={width - padR} y1={y(0)} y2={y(0)} stroke="var(--line-strong)" />
      </svg>
      {hover !== null && data[hover] && (
        <div className="tip" style={{ left: Math.min(Math.max(padL + band * hover + band / 2, 80), width - 80), top: y(totals[hover]) }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>{xLabel(data[hover].x)}</div>
          {series.map((s) => (
            <div className="tip-row" key={s.key}>
              <span><i style={{ width: 10, height: 2, background: s.color, display: 'inline-block', borderRadius: 2 }} />{s.label}</span>
              <b>{tipFormat(data[hover].values[s.key] ?? 0)}</b>
            </div>
          ))}
          {series.length > 1 && (
            <div className="tip-row" style={{ borderTop: '1px solid var(--line)', marginTop: 4, paddingTop: 4 }}>
              <span>Total</span>
              <b>{tipFormat(totals[hover])}</b>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Horizontal bars: single magnitude per row, value at the tip. */
export function HBars({ rows, format, color = 'var(--brand)', empty }: { rows: { label: ReactNode; value: number; sub?: ReactNode; color?: string; key: string }[]; format: (v: number) => string; color?: string; empty?: string }) {
  const max = Math.max(...rows.map((r) => r.value), 0)
  if (!rows.length) return <p className="muted small" style={{ padding: '8px 0' }}>{empty ?? 'Nothing in this period.'}</p>
  return (
    <div>
      {rows.map((r) => (
        <div className="hbar-row" key={r.key} title={`${typeof r.label === 'string' ? r.label : ''} ${format(r.value)}`}>
          <div style={{ minWidth: 0 }}>
            <div className="small" style={{ fontWeight: 550, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</div>
            {r.sub && <div className="tiny faint">{r.sub}</div>}
          </div>
          <div className="small num" style={{ fontWeight: 600 }}>{format(r.value)}</div>
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: `${max ? (r.value / max) * 100 : 0}%`, background: r.color ?? color }} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Tall segmented bar: one whole split into parts, share printed inside where it fits. */
export function SegmentBar({ parts }: { parts: { key: string; label: string; value: number; color: string; ink?: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0)
  if (!total) return <div className="segbar" style={{ background: 'var(--sunken)' }} />
  return (
    <div>
      <div className="segbar" role="img" aria-label={parts.map((p) => `${p.label} ${Math.round((p.value / total) * 100)}%`).join(', ')}>
        {parts.filter((p) => p.value > 0).map((p) => {
          const pct = (p.value / total) * 100
          return (
            <div key={p.key} style={{ width: `${pct}%`, background: p.color, color: p.ink ?? '#fff' }} title={`${p.label}: ${Math.round(pct)}%`}>
              {pct >= 12 ? `${Math.round(pct)}%` : ''}
            </div>
          )
        })}
      </div>
      <div className="legend" style={{ marginTop: 10 }}>
        {parts.map((p) => (
          <span key={p.key}><i style={{ background: p.color }} />{p.label}</span>
        ))}
      </div>
    </div>
  )
}
