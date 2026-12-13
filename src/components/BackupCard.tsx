import { useState } from 'react'
import { todayIST } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import { IconDownload, IconInfo } from './icons'
import { useToast } from './ui'

const TABLES: [string, string][] = [
  ['patients', 'id'], ['visits', 'id'], ['visit_items', 'id'], ['services', 'id'],
  ['inventory_items', 'id'], ['stock_movements', 'id'], ['doctors', 'id'],
  ['departments', 'code'], ['clinic_settings', 'id'], ['profiles', 'id'], ['invites', 'email'],
]

async function fetchAll(table: string, orderBy: string) {
  const rows: unknown[] = []
  const page = 1000
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase.from(table).select('*').order(orderBy).range(from, from + page - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if (!data || data.length < page) break
  }
  return rows
}

export default function BackupCard() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  async function downloadNow() {
    setBusy(true)
    try {
      const out: Record<string, unknown> = { app: 'Zivanta', created: new Date().toISOString() }
      for (const [t, o] of TABLES) out[t] = await fetchAll(t, o)
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `Zivanta-backup-${todayIST()}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      toast('Backup downloaded')
    } catch (e) {
      toast(errMsg(e), true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Backups</h2>
          <div className="sub">Keep a full copy of all patients, bills, services and stock on the clinic computer.</div>
        </div>
      </div>
      <div className="card-pad stack">
        <div className="grid-2">
          <div className="stack" style={{ gap: 10, padding: 16, border: '1px solid var(--line)', borderRadius: 'var(--radius)' }}>
            <h3>Daily backup to this PC (Windows)</h3>
            <ol className="small muted" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
              <li>Download the kit and unzip it.</li>
              <li>Double-click <b>Install Zivanta Backup.bat</b>.</li>
              <li>Pick the folder or drive (e.g. <span className="mono">D:\Zivanta Backups</span>), enter the Zivanta login and the daily time.</li>
              <li>A dated ZIP (Excel-ready CSV + JSON) is saved every day. If the PC was off, it runs when it is switched on.</li>
            </ol>
            <a className="btn btn-primary" href="/downloads/Zivanta-PC-Backup.zip" download>
              <IconDownload /> Download PC backup kit
            </a>
          </div>
          <div className="stack" style={{ gap: 10, padding: 16, border: '1px solid var(--line)', borderRadius: 'var(--radius)' }}>
            <h3>Back up right now</h3>
            <p className="small muted">Downloads everything as one file to this device. Use it before big changes, or on a computer without the daily backup.</p>
            <button className="btn" onClick={downloadNow} disabled={busy}>
              <IconDownload /> {busy ? 'Preparing…' : 'Download full backup'}
            </button>
          </div>
        </div>
        <div className="notice info">
          <IconInfo />
          <div>Keep backups on a different drive or an external/USB drive from the one Windows runs on, so a failed disk doesn't take both copies.</div>
        </div>
      </div>
    </section>
  )
}
