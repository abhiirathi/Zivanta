import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconDownload, IconPlus, IconSearch, IconUsers } from '../components/icons'
import { Empty, ErrorNote, Loading } from '../components/ui'
import { downloadCSV, fmtDate } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import type { Patient } from '../lib/types'

type Row = Patient & { visits: { visit_date: string; dept: string }[] }

export default function Patients() {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const t = setTimeout(async () => {
      let query = supabase.from('patients').select('*, visits(visit_date, dept)').order('created_at', { ascending: false }).limit(200)
      const s = q.trim()
      if (s.length >= 2) {
        const digits = s.replace(/\D/g, '')
        const safe = s.replace(/[%,()]/g, ' ')
        query = query.or(digits.length >= 3 ? `phone.ilike.%${digits}%,name.ilike.%${safe}%` : `name.ilike.%${safe}%`)
      }
      const { data, error } = await query
      if (error) setError(errMsg(error))
      setRows((data as Row[]) ?? [])
    }, 200)
    return () => clearTimeout(t)
  }, [q])

  async function exportAll() {
    const { data, error } = await supabase.from('patients').select('*, visits(visit_date)').order('created_at')
    if (error) return setError(errMsg(error))
    downloadCSV('zivanta-patients.csv', [
      ['Name', 'Age', 'Gender', 'Mobile', 'Address', 'Allergies', 'Medical history', 'Registered', 'Visits', 'Last visit'],
      ...((data as Row[]) ?? []).map((p) => {
        const dates = p.visits.map((v) => v.visit_date).sort()
        return [p.name, p.age, p.gender, p.phone, p.address, p.allergies, p.medical_history, p.created_at.slice(0, 10), dates.length, dates.at(-1) ?? '']
      }),
    ])
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Patients</h1>
          <p className="sub">Search by name or mobile number.</p>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={exportAll}>
            <IconDownload /> Export
          </button>
          <Link to="/new" className="btn btn-primary">
            <IconPlus /> New OPD slip
          </Link>
        </div>
      </div>
      <div style={{ position: 'relative', marginBottom: 16 }}>
        <IconSearch style={{ position: 'absolute', left: 13, top: 13, color: 'var(--ink-3)' }} />
        <input className="input" style={{ paddingLeft: 40 }} placeholder="Name or mobile number" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="card">
        {!rows ? (
          <Loading />
        ) : rows.length === 0 ? (
          <Empty icon={<IconUsers />} title={q ? 'No patient found' : 'No patients yet'}>
            {q ? 'Check the spelling or number, or register them with a new OPD slip.' : 'Patients appear here once their first slip is created.'}
          </Empty>
        ) : (
          <div className="list">
            {rows.map((p) => {
              const last = p.visits.map((v) => v.visit_date).sort().at(-1)
              const depts = [...new Set(p.visits.map((v) => v.dept))]
              return (
                <Link key={p.id} to={`/patients/${p.id}`} className="list-row">
                  <div className="avatar">{p.name.slice(0, 1).toUpperCase()}</div>
                  <div className="grow">
                    <div className="title">{p.name}</div>
                    <div className="small muted">{[p.age != null ? `${p.age} yrs` : null, p.gender, p.phone].filter(Boolean).join(' · ') || '—'}</div>
                  </div>
                  <div className="right">
                    <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                      {depts.map((d) => <span key={d} className={`dot ${d}`} style={{ width: 8, height: 8, borderRadius: 9 }} title={d} />)}
                      <span className="small" style={{ fontWeight: 550 }}>{p.visits.length} visit{p.visits.length === 1 ? '' : 's'}</span>
                    </div>
                    <div className="tiny faint">{last ? `Last ${fmtDate(last)}` : ''}</div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}
