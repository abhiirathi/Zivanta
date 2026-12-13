import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { IconCheck, IconSearch, IconX } from '../components/icons'
import { ErrorNote, Field, useToast } from '../components/ui'
import { useAuth } from '../lib/auth'
import { money } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import { DEPTS, PAYMENT_MODES, type Dept, type Patient, type PaymentMode, type Service } from '../lib/types'

const emptyPatient = { name: '', age: '', gender: '' as '' | 'Male' | 'Female' | 'Other', phone: '', address: '', allergies: '', medical_history: '' }

export default function NewVisit() {
  const { departments, doctors } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const [params] = useSearchParams()

  const [dept, setDept] = useState<Dept | null>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Patient[]>([])
  const [patient, setPatient] = useState<Patient | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [p, setP] = useState(emptyPatient)
  const [showMedical, setShowMedical] = useState(false)

  const [doctor, setDoctor] = useState('')
  const [complaint, setComplaint] = useState('')
  const [fee, setFee] = useState('')
  const [mode, setMode] = useState<PaymentMode>('Cash')
  const [status, setStatus] = useState<'paid' | 'pending'>('paid')
  const [services, setServices] = useState<Service[]>([])
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // preselect a patient when coming from the patient page
  useEffect(() => {
    const pid = params.get('patient')
    if (!pid) return
    supabase.from('patients').select('*').eq('id', pid).maybeSingle().then(({ data }) => data && setPatient(data as Patient))
  }, [params])

  useEffect(() => {
    if (!dept) return
    const d = departments.find((x) => x.code === dept)
    setFee(String(d?.consultation_fee ?? 300))
    setPicked([])
    setDoctor((cur) => (doctors.some((x) => x.name === cur && x.dept !== dept) ? '' : cur))
    supabase
      .from('services')
      .select('*')
      .eq('dept', dept)
      .eq('active', true)
      .order('name')
      .then(({ data }) => setServices((data as Service[]) ?? []))
  }, [dept, departments, doctors])

  // patient search (name or phone)
  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      return
    }
    const t = setTimeout(async () => {
      const digits = q.replace(/\D/g, '')
      const safe = q.replace(/[%,()]/g, ' ')
      const filter = digits.length >= 3 ? `phone.ilike.%${digits}%,name.ilike.%${safe}%` : `name.ilike.%${safe}%`
      const { data } = await supabase.from('patients').select('*').or(filter).order('created_at', { ascending: false }).limit(8)
      setResults((data as Patient[]) ?? [])
    }, 220)
    return () => clearTimeout(t)
  }, [query])

  const deptDoctors = doctors.filter((d) => d.active && d.dept === dept)
  const servicesTotal = useMemo(() => services.filter((s) => picked.includes(s.id) && s.sittings <= 1).reduce((a, s) => a + Number(s.rate), 0), [services, picked])
  const planPick = services.find((s) => picked.includes(s.id) && s.sittings > 1)
  const total = (Number(fee) || 0) + servicesTotal

  function startNew() {
    setIsNew(true)
    setPatient(null)
    const q = query.trim()
    setP({ ...emptyPatient, ...(/^\+?[\d\s-]{6,}$/.test(q) ? { phone: q.replace(/\D/g, '') } : { name: q }) })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!dept) return setError('Choose Dental or Derma first.')
    if (!patient && !isNew) return setError('Find the patient or add a new one.')
    if (isNew && !p.name.trim()) return setError('Patient name is required.')
    if (isNew && p.phone && !/^\d{10}$/.test(p.phone.replace(/\D/g, '').slice(-10))) return setError('Enter a 10-digit mobile number.')
    setBusy(true)
    try {
      let patientId = patient?.id
      if (isNew) {
        const { data, error } = await supabase
          .from('patients')
          .insert({
            name: p.name.trim(),
            age: p.age ? Number(p.age) : null,
            gender: p.gender || null,
            phone: p.phone ? p.phone.replace(/\D/g, '').slice(-10) : null,
            address: p.address.trim() || null,
            allergies: p.allergies.trim() || null,
            medical_history: p.medical_history.trim() || null,
          })
          .select()
          .single()
        if (error) throw error
        patientId = data.id
      }
      const { data: visit, error: vErr } = await supabase
        .from('visits')
        .insert({
          dept,
          patient_id: patientId,
          doctor_name: doctor.trim() || null,
          chief_complaint: complaint.trim() || null,
          consultation_fee: Number(fee) || 0,
          payment_mode: mode,
          payment_status: status,
        })
        .select('id, slip_no')
        .single()
      if (vErr) throw vErr
      const items = services
        .filter((s) => picked.includes(s.id) && s.sittings <= 1)
        .map((s) => ({ visit_id: visit.id, kind: 'service', service_id: s.id, name: s.name, rate: s.rate, qty: 1 }))
      if (items.length) {
        const { error } = await supabase.from('visit_items').insert(items)
        if (error) throw error
      }
      toast(`Slip ${visit.slip_no} created`)
      nav(`/visits/${visit.id}?new=1${planPick ? `&plan=${planPick.id}` : ''}`)
    } catch (e) {
      setError(errMsg(e))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="page-head">
        <div>
          <h1>New OPD slip</h1>
          <p className="sub">Register the patient, collect the consultation fee and print the slip.</p>
        </div>
      </div>

      <div className="split">
        <div className="stack">
          <section className="card card-pad stack">
            <h2>1. Department</h2>
            <div className="dept-pick">
              {DEPTS.map((d) => {
                const dep = departments.find((x) => x.code === d.code)
                return (
                  <button type="button" key={d.code} className={`dept-opt ${d.code} ${dept === d.code ? 'on' : ''}`} onClick={() => setDept(d.code)} aria-pressed={dept === d.code}>
                    <span className={`dot ${d.code}`} style={{ width: 12, height: 12, borderRadius: 9 }} />
                    <span style={{ flex: 1 }}>
                      <strong>{d.name}</strong>
                      <small>
                        Slip {dep?.prefix ?? d.code}_{String((dep?.last_seq ?? 0) + 1).padStart(3, '0')} · consult {money(dep?.consultation_fee ?? 300)}
                      </small>
                    </span>
                    {dept === d.code && <IconCheck />}
                  </button>
                )
              })}
            </div>
          </section>

          <section className="card card-pad stack">
            <div className="row between">
              <h2>2. Patient</h2>
              {(patient || isNew) && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setPatient(null); setIsNew(false) }}>
                  Change
                </button>
              )}
            </div>

            {patient ? (
              <div className="picked">
                <div className="avatar" style={{ background: '#fff' }}>{patient.name.slice(0, 1).toUpperCase()}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{patient.name}</div>
                  <div className="small muted">
                    {[patient.age != null ? `${patient.age} yrs` : null, patient.gender, patient.phone].filter(Boolean).join(' · ') || 'No details'}
                  </div>
                  {patient.allergies && <div className="small" style={{ color: 'var(--bad)', marginTop: 2 }}>Allergies: {patient.allergies}</div>}
                </div>
                <span className="badge good">Returning</span>
              </div>
            ) : isNew ? (
              <div className="form-grid">
                <Field label="Full name" className="col-4">
                  <input className="input" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} required autoFocus autoComplete="off" />
                </Field>
                <Field label="Age" className="col-2">
                  <input className="input" type="number" min={0} max={130} inputMode="numeric" value={p.age} onChange={(e) => setP({ ...p, age: e.target.value })} />
                </Field>
                <div className="field col-6">
                  <span>Gender</span>
                  <div className="seg">
                    {(['Male', 'Female', 'Other'] as const).map((g) => (
                      <button type="button" key={g} className={p.gender === g ? 'on' : ''} onClick={() => setP({ ...p, gender: g })}>
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
                <Field label="Mobile number" className="col-3">
                  <input className="input" type="tel" inputMode="tel" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} placeholder="10 digits" autoComplete="off" />
                </Field>
                <Field label="Address / area" className="col-3">
                  <input className="input" value={p.address} onChange={(e) => setP({ ...p, address: e.target.value })} autoComplete="off" />
                </Field>
                <div className="col-6">
                  {!showMedical ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowMedical(true)}>
                      + Allergies and medical history
                    </button>
                  ) : (
                    <div className="form-grid">
                      <Field label="Allergies" className="col-3">
                        <input className="input" value={p.allergies} onChange={(e) => setP({ ...p, allergies: e.target.value })} placeholder="e.g. penicillin, latex" />
                      </Field>
                      <Field label="Medical history" className="col-3">
                        <input className="input" value={p.medical_history} onChange={(e) => setP({ ...p, medical_history: e.target.value })} placeholder="e.g. diabetes, BP, pregnancy" />
                      </Field>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <div style={{ position: 'relative' }}>
                  <IconSearch style={{ position: 'absolute', left: 12, top: 13, color: 'var(--ink-3)' }} />
                  <input
                    className="input"
                    style={{ paddingLeft: 38 }}
                    placeholder="Search by mobile number or name"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    autoComplete="off"
                  />
                </div>
                {results.length > 0 && (
                  <div className="results">
                    {results.map((r) => (
                      <button type="button" key={r.id} className="result" onClick={() => setPatient(r)}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 550 }}>{r.name}</div>
                          <div className="small muted">{[r.age != null ? `${r.age} yrs` : null, r.gender, r.phone].filter(Boolean).join(' · ')}</div>
                        </div>
                        <span className="small faint">Select</span>
                      </button>
                    ))}
                  </div>
                )}
                <button type="button" className="btn btn-block" style={{ marginTop: 10 }} onClick={startNew}>
                  {query.trim().length >= 2 && results.length === 0 ? `No match. Add "${query.trim()}" as a new patient` : 'New patient'}
                </button>
              </div>
            )}
          </section>

          <section className="card card-pad stack">
            <h2>3. Consultation</h2>
            <div className="form-grid">
              <Field label="Doctor" className="col-3">
                <input className="input" list="doctor-list" value={doctor} onChange={(e) => setDoctor(e.target.value)} placeholder={deptDoctors[0]?.name ?? 'Doctor name'} autoComplete="off" />
                <datalist id="doctor-list">
                  {deptDoctors.map((d) => (
                    <option key={d.id} value={d.name} />
                  ))}
                </datalist>
              </Field>
              <Field label="Consultation fee (₹)" className="col-3">
                <input className="input num" type="number" min={0} inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} disabled={!dept} />
              </Field>
              <Field label="Chief complaint" hint="optional" className="col-6">
                <input className="input" value={complaint} onChange={(e) => setComplaint(e.target.value)} placeholder={dept === 'derma' ? 'e.g. hair fall, acne, pigmentation' : 'e.g. tooth pain, cleaning, braces'} />
              </Field>
            </div>
            {dept && services.length > 0 && (
              <div className="field">
                <span>Treatments done today <span className="hint">· optional, can be added later</span></span>
                <div className="row" style={{ gap: 8 }}>
                  {services.map((s) => {
                    const on = picked.includes(s.id)
                    return (
                      <button
                        type="button"
                        key={s.id}
                        className={`btn btn-sm ${on ? 'btn-primary' : ''}`}
                        onClick={() => {
                          if (on) return setPicked(picked.filter((x) => x !== s.id))
                          // only one multi-sitting plan can be set up per new slip; more can be added on the visit page
                          const rest = s.sittings > 1 ? picked.filter((x) => (services.find((y) => y.id === x)?.sittings ?? 1) <= 1) : picked
                          setPicked([...rest, s.id])
                        }}
                        aria-pressed={on}
                      >
                        {on ? <IconCheck /> : null}
                        {s.name} · {money(s.rate)}
                        {s.sittings > 1 && <span className="tiny" style={{ opacity: 0.8 }}>· {s.sittings} sittings</span>}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="card card-pad stack" style={{ position: 'sticky', top: 20 }}>
          <h2>Payment</h2>
          <div className="field">
            <span>Mode</span>
            <div className="seg">
              {PAYMENT_MODES.map((m) => (
                <button type="button" key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>Status</span>
            <div className="seg">
              <button type="button" className={status === 'paid' ? 'on' : ''} onClick={() => setStatus('paid')}>
                Paid now
              </button>
              <button type="button" className={status === 'pending' ? 'on' : ''} onClick={() => setStatus('pending')}>
                Pay later
              </button>
            </div>
          </div>
          <div className="divider" />
          <div className="totals">
            <span className="muted">Consultation</span>
            <span className="num right">{money(Number(fee) || 0)}</span>
            {planPick && (
              <p className="small muted" style={{ gridColumn: '1 / -1' }}>
                {planPick.name} takes {planPick.sittings} sittings. After you create the slip you choose full payment or installments.
              </p>
            )}
            {servicesTotal > 0 && (
              <>
                <span className="muted">Treatments ({picked.length})</span>
                <span className="num right">{money(servicesTotal)}</span>
              </>
            )}
            <span className="grand">Total</span>
            <span className="grand num right">{money(total)}</span>
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <button className="btn btn-primary btn-block" disabled={busy || !dept}>
            {busy ? 'Creating…' : 'Create slip'}
          </button>
          {!dept && <p className="small faint" style={{ textAlign: 'center' }}>Choose a department to continue</p>}
          {(patient || isNew) && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setPatient(null); setIsNew(false); setP(emptyPatient) }}>
              <IconX /> Clear patient
            </button>
          )}
        </aside>
      </div>
    </form>
  )
}
