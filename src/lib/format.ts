const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const inr2 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

export const money = (v: number | string | null | undefined) => inr.format(Number(v ?? 0))
export const money2 = (v: number | string | null | undefined) => inr2.format(Number(v ?? 0))
export const qty = (v: number | string | null | undefined) => num.format(Number(v ?? 0))

/** Compact rupees for chart axes: ₹950, ₹12K, ₹1.2L, ₹3.4Cr */
export function moneyCompact(v: number): string {
  const a = Math.abs(v)
  if (a >= 1e7) return `₹${trim(v / 1e7)}Cr`
  if (a >= 1e5) return `₹${trim(v / 1e5)}L`
  if (a >= 1e3) return `₹${trim(v / 1e3)}K`
  return `₹${Math.round(v)}`
}
const trim = (n: number) => (Math.round(n * 10) / 10).toString()

/** Today's date in India, as YYYY-MM-DD */
export function todayIST(): string {
  return isoIST(new Date())
}
export function isoIST(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export function startOfMonth(iso: string): string {
  return iso.slice(0, 8) + '01'
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00+05:30' : iso)
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
}
export function fmtDay(iso: string): string {
  const d = new Date(iso + 'T00:00:00+05:30')
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
}
export function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
}
export function fmtDateTime(iso: string): string {
  return `${fmtDate(iso)}, ${fmtTime(iso)}`
}

export function pctChange(now: number, prev: number): number | null {
  if (!prev) return null
  return ((now - prev) / prev) * 100
}

/** Escape a value for CSV */
export function toCSV(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((r) => r.map((c) => {
      const s = c == null ? '' : String(c)
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }).join(','))
    .join('\n')
}
export function downloadCSV(name: string, rows: (string | number | null | undefined)[][]) {
  const blob = new Blob(['﻿' + toCSV(rows)], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
