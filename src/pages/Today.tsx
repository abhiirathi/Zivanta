import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconClock, IconList, IconPlus } from '../components/icons'
import { DeptChip, Empty, ErrorNote, Loading } from '../components/ui'
import { useAuth } from '../lib/auth'
import { fmtDate, fmtTime, money, todayIST } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import type { Visit } from '../lib/types'

export default function Today() {
  const { profile } = useAuth()
  const [visits, setVisits] = useState<Visit[] | null>(null)
  const [error, setError] = useState('')
  const today = todayIST()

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
  const pending = list.filter((v) => v.payment_status === 'pending').reduce((s, v) => s + Number(v.total), 0)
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
            <span className="dot derma" style={{ width: 8, height: 8, borderRadius: 9 }} /> Derma & Hair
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
