import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { IconArrowLeft, IconEdit, IconPlus, IconTrash } from '../components/icons'
import { PatientLedger, PlanCard, PlanHistory } from '../components/Plans'
import { DeptChip, ErrorNote, Field, Loading, Modal, useToast } from '../components/ui'
import { useAuth } from '../lib/auth'
import { fmtDate, money } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import type { Patient, Plan, PlanPayment, Visit } from '../lib/types'

export default function PatientDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const { isOwner } = useAuth()
  const [p, setP] = useState<Patient | null>(null)
  const [visits, setVisits] = useState<(Visit & { visit_items: { name: string; kind: string }[] })[]>([])
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [plans, setPlans] = useState<Plan[]>([])
  const [pays, setPays] = useState<(PlanPayment & { treatment_plans?: { name: string } | null })[]>([])
  const [openPlan, setOpenPlan] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('patients').select('*').eq('id', id!).maybeSingle(),
      supabase.from('visits').select('*, visit_items(name, kind)').eq('patient_id', id!).order('created_at', { ascending: false }),
      supabase.from('plan_overview').select('*').eq('patient_id', id!).order('created_at', { ascending: false }),
    ])
    if (a.error || !a.data) setError(a.error ? errMsg(a.error) : 'Patient not found.')
    setP(a.data as Patient)
    setVisits((b.data as typeof visits) ?? [])
    const pl = (c.data as Plan[]) ?? []
    setPlans(pl)
    if (pl.length) {
      const { data } = await supabase.from('plan_payments').select('*, treatment_plans(name)').in('plan_id', pl.map((x) => x.id)).order('created_at')
      setPays((data as typeof pays) ?? [])
    } else setPays([])
  }, [id])
  useEffect(() => { load() }, [load])

  async function remove() {
    if (!p) return
    if (visits.length) return toast('Delete this patient’s visits first.', true)
    if (!window.confirm(`Delete ${p.name}? This cannot be undone.`)) return
    const { error } = await supabase.from('patients').delete().eq('id', p.id)
    if (error) return toast(errMsg(error), true)
    toast('Patient deleted')
    nav('/patients')
  }

  if (error) return <ErrorNote>{error}</ErrorNote>
  if (!p) return <Loading />
  const spent = visits.reduce((a, v) => a + Number(v.total), 0)
  const pending = visits.filter((v) => v.payment_status === 'pending').reduce((a, v) => a + Number(v.total) - Number(v.plan_total ?? 0), 0)
  const planDue = plans.filter((x) => x.status === 'active').reduce((a, x) => a + Number(x.balance), 0)
  const activePlans = plans.filter((x) => x.status === 'active')
  const nextDue = activePlans.map((x) => x.next_due).filter(Boolean).sort()[0]

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/patients" className="btn btn-ghost btn-sm back-link" style={{ marginLeft: -12, marginBottom: 6 }}>
            <IconArrowLeft /> Patients
          </Link>
          <h1 className="keep">{p.name}</h1>
          <p className="sub">{[p.age != null ? `${p.age} yrs` : null, p.gender, p.phone].filter(Boolean).join(' · ')} · registered {fmtDate(p.created_at)}</p>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={() => setEditing(true)}><IconEdit /> Edit details</button>
          <Link to={`/new?patient=${p.id}`} className="btn btn-primary"><IconPlus /> New OPD slip</Link>
        </div>
      </div>

      <div className="grid-3 stats-compact" style={{ marginBottom: 16 }}>
        <div className="card tile">
          <div className="tile-label">Balance due</div>
          <div className="tile-value" style={{ color: pending + planDue > 0 ? 'var(--warn)' : undefined }}>{money(pending + planDue)}</div>
          <div className="tile-foot">{planDue > 0 ? `${money(planDue)} on plans` : pending > 0 ? 'pending bills' : 'all settled'}</div>
        </div>
        <div className="card tile">
          <div className="tile-label">Treatment plans</div>
          <div className="tile-value">{activePlans.length}</div>
          <div className="tile-foot">{nextDue ? `next ${fmtDate(nextDue)}` : `${plans.length - activePlans.length} finished`}</div>
        </div>
        <div className="card tile">
          <div className="tile-label">Visits</div>
          <div className="tile-value">{visits.length}</div>
          <div className="tile-foot">{money(spent)} billed</div>
        </div>
      </div>

      <div className="split">
        <div className="stack">
        {plans.length > 0 && (
          <div className="card">
            <div className="card-head">
              <div>
                <h2>Treatment plans</h2>
                <div className="sub">Sittings, payments and what is left on each treatment</div>
              </div>
            </div>
            <div className="card-pad stack" style={{ gap: 12 }}>
              {plans.map((pl) => (
                <PlanCard
                  key={pl.id}
                  plan={pl}
                  action={
                    <button className="btn btn-sm btn-ghost" onClick={() => setOpenPlan(openPlan === pl.id ? null : pl.id)}>
                      {openPlan === pl.id ? 'Hide sittings and payments' : 'Show sittings and payments'}
                    </button>
                  }
                >
                  {openPlan === pl.id && <PlanHistory plan={pl} />}
                </PlanCard>
              ))}
            </div>
          </div>
        )}

        <PatientLedger visits={visits} plans={plans} payments={pays} />

        <div className="card">
          <div className="card-head">
            <div>
              <h2>Visit history</h2>
              <div className="sub">{visits.length} visit{visits.length === 1 ? '' : 's'} · {money(spent)} billed{pending ? ` · ${money(pending)} pending` : ''}</div>
            </div>
          </div>
          {visits.length === 0 ? (
            <p className="muted" style={{ padding: 20 }}>No visits yet.</p>
          ) : (
            <div className="list">
              {visits.map((v) => (
                <Link to={`/visits/${v.id}`} key={v.id} className="list-row">
                  <div className="grow">
                    <div className="row" style={{ gap: 8 }}>
                      <span className="slip">{v.slip_no}</span>
                      <DeptChip dept={v.dept} short />
                      {v.payment_status === 'pending' && <span className="badge warn">Pending</span>}
                    </div>
                    <div className="small muted" style={{ marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {v.visit_items?.length ? v.visit_items.map((i) => i.name).join(', ') : v.chief_complaint || 'Consultation'}
                    </div>
                  </div>
                  <div className="right">
                    <div className="num" style={{ fontWeight: 600 }}>{money(v.total)}</div>
                    <div className="tiny faint">{fmtDate(v.visit_date)}</div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
        </div>
        <div className="stack">
          <div className="card card-pad">
            <h3 style={{ marginBottom: 12 }}>Details</h3>
            <dl className="kv">
              <dt>Mobile</dt><dd>{p.phone ? <a href={`tel:${p.phone}`}>{p.phone}</a> : '—'}</dd>
              <dt>Address</dt><dd>{p.address || '—'}</dd>
              <dt>Allergies</dt><dd style={p.allergies ? { color: 'var(--bad)', fontWeight: 550 } : undefined}>{p.allergies || 'None recorded'}</dd>
              <dt>History</dt><dd>{p.medical_history || '—'}</dd>
            </dl>
          </div>
          {isOwner && (
            <button className="btn btn-danger" onClick={remove}><IconTrash /> Delete patient</button>
          )}
        </div>
      </div>
      {editing && <EditPatient p={p} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load() }} />}
    </>
  )
}

function EditPatient({ p, onClose, onSaved }: { p: Patient; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [f, setF] = useState({
    name: p.name, age: p.age?.toString() ?? '', gender: p.gender ?? '', phone: p.phone ?? '', address: p.address ?? '',
    allergies: p.allergies ?? '', medical_history: p.medical_history ?? '',
  })
  const [busy, setBusy] = useState(false)
  async function save() {
    if (!f.name.trim()) return toast('Name is required', true)
    setBusy(true)
    const { error } = await supabase.from('patients').update({
      name: f.name.trim(), age: f.age ? Number(f.age) : null, gender: f.gender || null,
      phone: f.phone ? f.phone.replace(/\D/g, '').slice(-10) : null, address: f.address.trim() || null,
      allergies: f.allergies.trim() || null, medical_history: f.medical_history.trim() || null,
    }).eq('id', p.id)
    setBusy(false)
    if (error) return toast(errMsg(error), true)
    toast('Saved')
    onSaved()
  }
  return (
    <Modal title="Edit patient" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={busy}>Save</button></>}>
      <div className="form-grid">
        <Field label="Full name" className="col-4"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Age" className="col-2"><input className="input" type="number" min={0} max={130} value={f.age} onChange={(e) => setF({ ...f, age: e.target.value })} /></Field>
        <div className="field col-6">
          <span>Gender</span>
          <div className="seg">
            {(['Male', 'Female', 'Other'] as const).map((g) => (
              <button type="button" key={g} className={f.gender === g ? 'on' : ''} onClick={() => setF({ ...f, gender: g })}>{g}</button>
            ))}
          </div>
        </div>
        <Field label="Mobile" className="col-3"><input className="input" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="Address / area" className="col-3"><input className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        <Field label="Allergies" className="col-6"><input className="input" value={f.allergies} onChange={(e) => setF({ ...f, allergies: e.target.value })} /></Field>
        <Field label="Medical history" className="col-6"><textarea className="textarea" value={f.medical_history} onChange={(e) => setF({ ...f, medical_history: e.target.value })} /></Field>
      </div>
    </Modal>
  )
}
