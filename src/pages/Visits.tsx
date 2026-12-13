import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import DateRange, { type Range } from '../components/DateRange'
import { IconDownload, IconList, IconSearch } from '../components/icons'
import { Empty, ErrorNote, Loading } from '../components/ui'
import { addDays, downloadCSV, fmtDate, money, todayIST } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import type { Dept, Visit } from '../lib/types'

const LIMIT = 1000

export default function Visits() {
  const nav = useNavigate()
  const [range, setRange] = useState<Range>({ from: addDays(todayIST(), -6), to: todayIST() })
  const [dept, setDept] = useState<Dept | 'all'>('all')
  const [status, setStatus] = useState<'all' | 'paid' | 'pending'>('all')
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<Visit[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    setRows(null)
    let query = supabase
      .from('visits')
      .select('*, patients(name, age, gender, phone, address)')
      .gte('visit_date', range.from)
      .lte('visit_date', range.to)
      .order('created_at', { ascending: false })
      .limit(LIMIT)
    if (dept !== 'all') query = query.eq('dept', dept)
    if (status !== 'all') query = query.eq('payment_status', status)
    query.then(({ data, error }) => {
      if (error) setError(errMsg(error))
      setRows((data as Visit[]) ?? [])
    })
  }, [range, dept, status])

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!rows) return []
    if (!s) return rows
    return rows.filter((v) => v.slip_no.toLowerCase().includes(s) || v.patients?.name.toLowerCase().includes(s) || (v.patients?.phone ?? '').includes(s) || (v.doctor_name ?? '').toLowerCase().includes(s))
  }, [rows, q])

  const total = filtered.reduce((a, v) => a + Number(v.total), 0)

  function exportCSV() {
    downloadCSV(`zivanta-visits-${range.from}-to-${range.to}.csv`, [
      ['Slip', 'Date', 'Department', 'Patient', 'Age', 'Gender', 'Mobile', 'Address', 'Doctor', 'Complaint', 'Consultation', 'Treatments', 'Products', 'Discount', 'Total', 'Payment mode', 'Status'],
      ...filtered.map((v) => [
        v.slip_no, v.visit_date, v.dept, v.patients?.name, v.patients?.age, v.patients?.gender, v.patients?.phone, v.patients?.address,
        v.doctor_name, v.chief_complaint, v.consultation_fee, v.services_total, v.products_total, v.discount, v.total, v.payment_mode, v.payment_status,
      ]),
    ])
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Visits</h1>
          <p className="sub">Every OPD slip, with filters.</p>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={exportCSV} disabled={!filtered.length}>
            <IconDownload /> Export CSV
          </button>
        </div>
      </div>

      <div className="card card-pad stack" style={{ marginBottom: 16 }}>
        <DateRange value={range} onChange={setRange} />
        <div className="filters">
          <div className="seg" role="group" aria-label="Department">
            {(['all', 'dental', 'derma'] as const).map((d) => (
              <button key={d} className={dept === d ? 'on' : ''} onClick={() => setDept(d)}>
                {d !== 'all' && <span className={`dot ${d}`} style={{ width: 8, height: 8, borderRadius: 9, display: 'inline-block' }} />}
                {d === 'all' ? 'All' : d === 'dental' ? 'Dental' : 'Derma & Hair'}
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Payment">
            {(['all', 'paid', 'pending'] as const).map((s) => (
              <button key={s} className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>
                {s === 'all' ? 'Any payment' : s === 'paid' ? 'Paid' : 'Pending'}
              </button>
            ))}
          </div>
          <div style={{ position: 'relative', flex: '1 1 220px' }}>
            <IconSearch style={{ position: 'absolute', left: 11, top: 9, color: 'var(--ink-3)' }} />
            <input className="input input-sm" style={{ paddingLeft: 36 }} placeholder="Slip, patient, mobile or doctor" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="card">
        <div className="card-head">
          <div>
            <h2>{rows ? `${filtered.length} visit${filtered.length === 1 ? '' : 's'}` : 'Loading'}</h2>
            <div className="sub">{money(total)} billed in this view</div>
          </div>
        </div>
        {!rows ? (
          <Loading />
        ) : filtered.length === 0 ? (
          <Empty icon={<IconList />} title="No visits match">Try a wider date range or clear the filters.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Slip</th>
                  <th className="hide-sm">Date</th>
                  <th>Patient</th>
                  <th className="hide-sm">Mobile</th>
                  <th className="hide-sm">Doctor</th>
                  <th className="hide-sm">Status</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((v) => (
                  <tr key={v.id} className="link" onClick={() => nav(`/visits/${v.id}`)}>
                    <td>
                      <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                        <span className={`dot ${v.dept}`} style={{ width: 8, height: 8, borderRadius: 9 }} title={v.dept} />
                        <span className="slip">{v.slip_no}</span>
                      </div>
                      <div className="tiny faint show-sm nowrap" style={{ marginTop: 2, paddingLeft: 16 }}>{fmtDate(v.visit_date)}</div>
                    </td>
                    <td className="nowrap hide-sm">{fmtDate(v.visit_date)}</td>
                    <td>
                      <div className="primary">{v.patients?.name}</div>
                      <div className="tiny faint">{[v.patients?.age != null ? `${v.patients.age}y` : null, v.patients?.gender].filter(Boolean).join(', ')}</div>
                    </td>
                    <td className="hide-sm num">{v.patients?.phone || '—'}</td>
                    <td className="hide-sm">{v.doctor_name || '—'}</td>
                    <td className="hide-sm">{v.payment_status === 'paid' ? <span className="badge good">{v.payment_mode}</span> : <span className="badge warn">Pending</span>}</td>
                    <td className="num" style={{ fontWeight: 600 }}>
                      {money(v.total)}
                      {v.payment_status === 'pending' && <div className="show-sm" style={{ marginTop: 3 }}><span className="badge warn">Pending</span></div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows && rows.length >= LIMIT && <div className="small faint" style={{ padding: '10px 20px' }}>Showing the latest {LIMIT}. Narrow the date range to see older visits.</div>}
      </div>
    </>
  )
}
