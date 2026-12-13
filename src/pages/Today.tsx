import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconClock, IconList, IconPlus } from '../components/icons'
import { DeptChip, Empty, ErrorNote, Loading } from '../components/ui'
import { useAuth } from '../lib/auth'
import { addDays, fmtDate, fmtTime, money, todayIST } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import type { FollowUp, Visit } from '../lib/types'

export default function Today() {
  const { profile } = useAuth()
  const [visits, setVisits] = useState<Visit[] | null>(null)
  const [error, setError] = useState('')
  const [follow, setFollow] = useState<FollowUp[] | null>(null)
  const today = todayIST()

  useEffect(() => {
    supabase
      .from('follow_ups')
      .select('*')
      .gte('due_date', addDays(today, -30))
      .lte('due_date', addDays(today, 1))
      .order('due_date')
      .then(({ data }) => setFollow((data as FollowUp[]) ?? []))
  }, [today])

  useEffect(() => {
    supabase
      .from('visits')
      .select('*, patients(name, age, gender, phone)')
      .eq('visit_date', today)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError(errMsg(error))
        setVisits((data as Visit[]) ?? [])
      })
  }, [today])

  const list = visits ?? []
  const dental = list.filter((v) => v.dept === 'dental')
  const derma = list.filter((v) => v.dept === 'derma')
  const billed = list.reduce((s, v) => s + Number(v.total), 0)
  const pending = list.filter((v) => v.payment_status === 'pending').reduce((s, v) => s + Number(v.total) - Number(v.plan_total ?? 0), 0)
  const firstName = (profile?.full_name || '').split(' ')[0]

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{firstName ? `Hello, ${firstName}` : 'Today'}</h1>
          <p className="sub">{fmtDate(today)} · front desk</p>
        </div>
        <div className="head-actions">
          <Link to="/visits" className="btn hide-sm">
            <IconList /> All visits
          </Link>
          <Link to="/new" className="btn btn-primary">
            <IconPlus /> New OPD slip
          </Link>
        </div>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="grid-4" style={{ marginBottom: 16 }}>
        <div className="card tile">
          <div className="tile-label">Patients today</div>
          <div className="tile-value">{list.length}</div>
          <div className="tile-foot">across both departments</div>
        </div>
        <div className="card tile">
          <div className="tile-label row" style={{ gap: 6 }}>
            <span className="dot dental" style={{ width: 8, height: 8, borderRadius: 9 }} /> Dental
          </div>
          <div className="tile-value">{dental.length}</div>
          <div className="tile-foot">{money(dental.reduce((s, v) => s + Number(v.total), 0))} billed</div>
        </div>
        <div className="card tile">
          <div className="tile-label row" style={{ gap: 6 }}>
            <span className="dot derma" style={{ width: 8, height: 8, borderRadius: 9 }} /> Derma
          </div>
          <div className="tile-value">{derma.length}</div>
          <div className="tile-foot">{money(derma.reduce((s, v) => s + Number(v.total), 0))} billed</div>
        </div>
        <div className="card tile">
          <div className="tile-label">Billed today</div>
          <div className="tile-value">{money(billed)}</div>
          <div className="tile-foot">{pending > 0 ? <span className="badge warn">{money(pending)} pending</span> : 'all paid'}</div>
        </div>
      </div>

      {follow && follow.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-head">
            <div>
              <h2>Follow-ups</h2>
              <div className="sub">Patients due back: overdue, today and tomorrow</div>
            </div>
            <span className="badge neutral">{follow.filter((f) => f.due_date <= today).length} due</span>
          </div>
          <div className="list">
            {follow.map((f) => {
              const when = f.due_date < today ? 'overdue' : f.due_date === today ? 'today' : 'tomorrow'
              return (
                <div key={f.kind + f.ref_id} className="list-row follow-row">
                  <span className={`dot ${f.dept}`} style={{ width: 8, height: 8, borderRadius: 9, flex: 'none' }} />
                  <Link to={`/patients/${f.patient_id}`} className="grow" style={{ textDecoration: 'none', color: 'inherit' }}>
                    <div className="row" style={{ gap: 8 }}>
                      <span className="title">{f.patient_name}</span>
                      <span className={`badge ${when === 'overdue' ? 'bad' : when === 'today' ? 'warn' : 'neutral'}`}>
                        {when === 'overdue' ? `Overdue · ${fmtDate(f.due_date)}` : when === 'today' ? 'Today' : 'Tomorrow'}
                      </span>
                    </div>
                    <div className="small muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {f.title}
                      {f.kind === 'plan' && f.seq && f.sittings_total ? ` (sitting ${f.seq} of ${f.sittings_total})` : ''}
                      {f.balance && Number(f.balance) > 0 ? ` · ${money(f.balance)} remaining` : ''}
                    </div>
                  </Link>
                  <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    {f.patient_phone && (
                      <a className="btn btn-sm btn-ghost" href={`tel:${f.patient_phone}`} aria-label={`Call ${f.patient_name}`}>Call</a>
                    )}
                    <Link className="btn btn-sm" to={`/new?patient=${f.patient_id}`}>New slip</Link>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-head">
          <div>
            <h2>Today's visits</h2>
            <div className="sub">Newest first. Tap a visit to add treatments or print the slip.</div>
          </div>
        </div>
        {visits === null ? (
          <Loading />
        ) : list.length === 0 ? (
          <Empty icon={<IconClock />} title="No patients yet today">
            Create the first OPD slip when a patient arrives.
          </Empty>
        ) : (
          <div className="list">
            {list.map((v) => (
              <Link key={v.id} to={`/visits/${v.id}`} className="list-row">
                <div className="grow">
                  <div className="row" style={{ gap: 8 }}>
                    <span className="slip">{v.slip_no}</span>
                    <DeptChip dept={v.dept} short />
                    {v.payment_status === 'pending' && <span className="badge warn">Pending</span>}
                  </div>
                  <div className="title" style={{ marginTop: 3 }}>
                    {v.patients?.name}
                    <span className="faint small" style={{ fontWeight: 400 }}>
                      {' '}
                      · {[v.patients?.age != null ? `${v.patients.age}y` : null, v.patients?.gender].filter(Boolean).join(', ')}
                    </span>
                  </div>
                </div>
                <div className="right">
                  <div className="num" style={{ fontWeight: 600 }}>{money(v.total)}</div>
                  <div className="tiny faint">{fmtTime(v.created_at)}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
