import { useState } from 'react'
import { addDays, startOfMonth, todayIST } from '../lib/format'

export type Range = { from: string; to: string }

export const PRESETS: { key: string; label: string; range: () => Range }[] = [
  { key: 'today', label: 'Today', range: () => ({ from: todayIST(), to: todayIST() }) },
  { key: 'yesterday', label: 'Yesterday', range: () => ({ from: addDays(todayIST(), -1), to: addDays(todayIST(), -1) }) },
  { key: '7d', label: '7 days', range: () => ({ from: addDays(todayIST(), -6), to: todayIST() }) },
  { key: '30d', label: '30 days', range: () => ({ from: addDays(todayIST(), -29), to: todayIST() }) },
  { key: 'month', label: 'This month', range: () => ({ from: startOfMonth(todayIST()), to: todayIST() }) },
  {
    key: 'lastmonth',
    label: 'Last month',
    range: () => {
      const end = addDays(startOfMonth(todayIST()), -1)
      return { from: startOfMonth(end), to: end }
    },
  },
]

export function presetFor(r: Range): string | null {
  return PRESETS.find((p) => {
    const x = p.range()
    return x.from === r.from && x.to === r.to
  })?.key ?? null
}

export default function DateRange({ value, onChange, presets = ['today', '7d', '30d', 'month', 'lastmonth'] }: { value: Range; onChange: (r: Range) => void; presets?: string[] }) {
  const active = presetFor(value)
  const [custom, setCustom] = useState(false)
  const showDates = custom || active === null || !presets.includes(active)
  return (
    <div className="filters">
      <div className="seg seg-scroll" role="group" aria-label="Date range">
        {PRESETS.filter((p) => presets.includes(p.key)).map((p) => (
          <button
            key={p.key}
            type="button"
            className={active === p.key && !custom ? 'on' : ''}
            onClick={() => {
              setCustom(false)
              onChange(p.range())
            }}
          >
            {p.label}
          </button>
        ))}
        <button type="button" className={showDates ? 'on' : ''} onClick={() => setCustom(true)}>
          Custom
        </button>
      </div>
      {showDates && (
        <div className="date-pair">
          <label className="field">
            <span>From</span>
            <input className="input input-sm" type="date" value={value.from} max={value.to} onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value })} />
          </label>
          <label className="field">
            <span>To</span>
            <input className="input input-sm" type="date" value={value.to} min={value.from} max={todayIST()} onChange={(e) => e.target.value && onChange({ ...value, to: e.target.value })} />
          </label>
        </div>
      )}
    </div>
  )
}
