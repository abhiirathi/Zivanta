import { useEffect, useState } from 'react'
import { fmtDate, todayIST } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import { IconCheck, IconClock, IconDownload, IconInfo } from './icons'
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

interface CloudBackup { day: string; created_at: string; tables: Record<string, number>; size_kb: number }

function saveJSON(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** Backups the database takes by itself every day at 7:00 PM IST (kept 30 days). */
function CloudBackups() {
  const toast = useToast()
  const [list, setList] = useState<CloudBackup[] | null>(null)
  const [getting, setGetting] = useState<string | null>(null)
  useEffect(() => {
    supabase.rpc('list_backups').then(({ data, error }) => {
      if (error) toast(errMsg(error), true)
      setList((data as CloudBackup[]) ?? [])
    })
  }, [toast])

  async function download(day: string) {
    setGetting(day)
    const { data, error } = await supabase.rpc('get_backup', { p_day: day })
    setGetting(null)
    if (error || !data) return toast(errMsg(error) || 'Backup not found', true)
    saveJSON(`Zivanta-backup-${day}.json`, data)
  }

  const last = list?.[0]
  const records = (b: CloudBackup) => Object.values(b.tables ?? {}).reduce((a, n) => a + Number(n), 0)
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="notice info" style={{ alignItems: 'center' }}>
        <IconClock />
        <div>
          <b>Automatic every day at 7:00 PM.</b> No one needs to do anything; the last 30 days are kept.
          {last && <div className="small">Last backup: {fmtDate(last.day)}, {new Date(last.created_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · {records(last)} records</div>}
        </div>
      </div>
      {list && list.length > 0 && (
        <div className="list bordered" style={{ maxHeight: 260, overflow: 'auto' }}>
          {list.map((b) => (
            <div key={b.day} className="list-row" style={{ minHeight: 52, padding: '8px 12px' }}>
              <IconCheck style={{ color: 'var(--good)', width: 16, height: 16, flex: 'none' }} />
              <div className="grow">
                <div className="small" style={{ fontWeight: 550 }}>{fmtDate(b.day)}</div>
                <div className="tiny faint">{records(b)} records · {b.size_kb} KB</div>
              </div>
              <button className="btn btn-sm" onClick={() => download(b.day)} disabled={getting === b.day}>
                <IconDownload /> {getting === b.day ? 'Preparing…' : 'Download'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function BackupCard() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  async function downloadNow() {
    setBusy(true)
    try {
      const out: Record<string, unknown> = { app: 'Zivanta', created: new Date().toISOString() }
      for (const [t, o] of TABLES) out[t] = await fetchAll(t, o)
      saveJSON(`Zivanta-backup-${todayIST()}.json`, out)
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
          <div className="sub">Full copies of all patients, bills, services and stock, taken automatically.</div>
        </div>
      </div>
      <div className="card-pad stack">
        <CloudBackups />
        <div className="grid-2">
          <div className="stack" style={{ gap: 10, padding: 16, border: '1px solid var(--line)', borderRadius: 'var(--radius)' }}>
            <h3>Also keep a copy on the clinic PC (Windows)</h3>
            <ol className="small muted" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
              <li>Download the kit and unzip it.</li>
              <li>Double-click <b>Install Zivanta Backup.bat</b>.</li>
              <li>Pick the folder or drive (e.g. <span className="mono">D:\Zivanta Backups</span>) and enter the Zivanta login once.</li>
              <li>From then on it runs by itself every day at 7:00 PM, with no windows or prompts, and saves a dated ZIP (Excel-ready CSV + JSON). If the PC was off at 7, it runs as soon as it is switched on.</li>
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
