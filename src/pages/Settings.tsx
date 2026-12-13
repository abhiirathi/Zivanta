import { useCallback, useEffect, useState } from 'react'
import { IconPlus, IconTrash } from '../components/icons'
import { DeptChip, Field, useToast } from '../components/ui'
import { useAuth } from '../lib/auth'
import { errMsg, supabase } from '../lib/supabase'
import { DEPTS, type ClinicSettings, type Dept, type Profile, type Role } from '../lib/types'
import { cleanUsername, emailToUsername, isValidUsername, usernameToEmail } from '../lib/username'
import BackupCard from '../components/BackupCard'

export default function Settings() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="sub">Clinic details on the slip, consultation fees, doctors and who can sign in.</p>
        </div>
      </div>
      <div className="stack">
        <ClinicCard />
        <FeesCard />
        <DoctorsCard />
        <TeamCard />
        <BackupCard />
        <PasswordCard />
      </div>
    </>
  )
}

function ClinicCard() {
  const { settings, refreshRefs } = useAuth()
  const toast = useToast()
  const [f, setF] = useState<ClinicSettings | null>(settings)
  useEffect(() => setF(settings), [settings])
  if (!f) return null
  async function save() {
    const { error } = await supabase.from('clinic_settings').update({ ...f, updated_at: new Date().toISOString() }).eq('id', 1)
    if (error) return toast(errMsg(error), true)
    toast('Clinic details saved')
    refreshRefs()
  }
  const set = (k: keyof ClinicSettings) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <section className="card">
      <div className="card-head"><div><h2>Clinic details</h2><div className="sub">Printed at the top of every OPD slip</div></div></div>
      <div className="card-pad">
        <div className="form-grid">
          <Field label="Clinic name" className="col-3"><input className="input" value={f.clinic_name} onChange={set('clinic_name')} /></Field>
          <Field label="Tagline" className="col-3"><input className="input" value={f.tagline ?? ''} onChange={set('tagline')} /></Field>
          <Field label="Address" className="col-6"><textarea className="textarea" value={f.address ?? ''} onChange={set('address')} /></Field>
          <Field label="Phone" className="col-2"><input className="input" value={f.phone ?? ''} onChange={set('phone')} /></Field>
          <Field label="Email" className="col-2"><input className="input" value={f.email ?? ''} onChange={set('email')} /></Field>
          <Field label="GSTIN" hint="optional" className="col-2"><input className="input" value={f.gstin ?? ''} onChange={set('gstin')} /></Field>
          <Field label="Slip footer" className="col-6"><input className="input" value={f.receipt_footer ?? ''} onChange={set('receipt_footer')} /></Field>
        </div>
        <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={save}>Save clinic details</button>
      </div>
    </section>
  )
}

function FeesCard() {
  const { departments, refreshRefs } = useAuth()
  const toast = useToast()
  const [fees, setFees] = useState<Record<string, string>>({})
  useEffect(() => setFees(Object.fromEntries(departments.map((d) => [d.code, String(d.consultation_fee)]))), [departments])
  async function save() {
    for (const d of departments) {
      const { error } = await supabase.from('departments').update({ consultation_fee: Number(fees[d.code]) || 0 }).eq('code', d.code)
      if (error) return toast(errMsg(error), true)
    }
    toast('Consultation fees saved')
    refreshRefs()
  }
  return (
    <section className="card">
      <div className="card-head"><div><h2>Consultation fees</h2><div className="sub">Default fee on every new OPD slip. The front desk can still change it for a patient.</div></div></div>
      <div className="card-pad">
        <div className="form-grid">
          {departments.map((d) => (
            <Field key={d.code} label={`${d.name} (₹)`} hint={`${d.last_seq} slips issued, next ${d.prefix}_${String(d.last_seq + 1).padStart(3, '0')}`} className="col-3">
              <input className="input num" type="number" min={0} value={fees[d.code] ?? ''} onChange={(e) => setFees({ ...fees, [d.code]: e.target.value })} />
            </Field>
          ))}
        </div>
        <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={save}>Save fees</button>
      </div>
    </section>
  )
}

function DoctorsCard() {
  const { doctors, refreshRefs } = useAuth()
  const toast = useToast()
  const [name, setName] = useState('')
  const [dept, setDept] = useState<Dept>('dental')
  async function add() {
    if (!name.trim()) return
    const { error } = await supabase.from('doctors').insert({ name: name.trim(), dept })
    if (error) return toast(errMsg(error), true)
    setName('')
    refreshRefs()
  }
  async function remove(id: string) {
    const { error } = await supabase.from('doctors').delete().eq('id', id)
    if (error) return toast(errMsg(error), true)
    refreshRefs()
  }
  return (
    <section className="card">
      <div className="card-head"><div><h2>Doctors</h2><div className="sub">Suggested on the OPD slip for each department</div></div></div>
      <div className="card-pad stack">
        <div className="filters">
          <Field label="Doctor name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Dr. …" onKeyDown={(e) => e.key === 'Enter' && add()} /></Field>
          <div className="seg">
            {DEPTS.map((d) => <button key={d.code} className={dept === d.code ? 'on' : ''} onClick={() => setDept(d.code)}>{d.name}</button>)}
          </div>
          <button className="btn" onClick={add}><IconPlus /> Add</button>
        </div>
        {doctors.length > 0 && (
          <div className="list" style={{ border: '1px solid var(--line)', borderRadius: 'var(--radius)' }}>
            {doctors.map((d) => (
              <div key={d.id} className="list-row" style={{ minHeight: 52 }}>
                <div className="grow title">{d.name}</div>
                <DeptChip dept={d.dept} short />
                <button className="btn btn-ghost icon-btn" onClick={() => remove(d.id)} aria-label={`Remove ${d.name}`}><IconTrash /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

interface Invite { email: string; role: Role; full_name: string | null; used_at: string | null }

function TeamCard() {
  const { profile } = useAuth()
  const toast = useToast()
  const [invites, setInvites] = useState<Invite[]>([])
  const [members, setMembers] = useState<Profile[]>([])
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role>('staff')

  const load = useCallback(async () => {
    const [i, m] = await Promise.all([
      supabase.from('invites').select('*').is('used_at', null).order('created_at'),
      supabase.from('profiles').select('*').order('created_at'),
    ])
    setInvites((i.data as Invite[]) ?? [])
    setMembers((m.data as Profile[]) ?? [])
  }, [])
  useEffect(() => { load() }, [load])

  async function invite() {
    const u = cleanUsername(email)
    if (!isValidUsername(u)) return toast('Usernames are 3–32 characters: letters, numbers, dot, dash or underscore', true)
    const e = usernameToEmail(u)
    // already signed up but without access? grant directly
    const existing = members.find((m) => m.email?.toLowerCase() === e)
    if (existing) {
      const { error } = await supabase.from('profiles').update({ role, full_name: existing.full_name || name.trim() || null }).eq('id', existing.id)
      if (error) return toast(errMsg(error), true)
      toast(`${u} now has ${role === 'owner' ? 'owner' : 'front desk'} access`)
    } else {
      const { error } = await supabase.from('invites').insert({ email: e, role, full_name: name.trim() || null })
      if (error) return toast(errMsg(error), true)
      toast(`Added. On the sign-in page, tap “Create login” and use the username ${u}.`)
    }
    setEmail('')
    setName('')
    load()
  }

  async function setMemberRole(m: Profile, r: Role | null) {
    if (m.id === profile?.id) return toast('You cannot change your own access', true)
    const { error } = await supabase.from('profiles').update({ role: r }).eq('id', m.id)
    if (error) return toast(errMsg(error), true)
    load()
  }

  async function cancelInvite(e: string) {
    const { error } = await supabase.from('invites').delete().eq('email', e)
    if (error) return toast(errMsg(error), true)
    load()
  }

  return (
    <section className="card">
      <div className="card-head"><div><h2>Team</h2><div className="sub">Front desk staff register patients and bills. Owners also see the dashboard, set rates and manage stock items.</div></div></div>
      <div className="card-pad stack">
        <div className="filters">
          <Field label="Username"><input className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="e.g. reception" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></Field>
          <Field label="Name" hint="optional"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <div className="seg">
            <button className={role === 'staff' ? 'on' : ''} onClick={() => setRole('staff')}>Front desk</button>
            <button className={role === 'owner' ? 'on' : ''} onClick={() => setRole('owner')}>Owner</button>
          </div>
          <button className="btn btn-primary" onClick={invite}><IconPlus /> Give access</button>
        </div>
        <div className="list" style={{ border: '1px solid var(--line)', borderRadius: 'var(--radius)' }}>
          {members.map((m) => (
            <div key={m.id} className="list-row" style={{ minHeight: 56 }}>
              <div className="avatar">{(emailToUsername(m.email) || '?').slice(0, 1).toUpperCase()}</div>
              <div className="grow">
                <div className="title">{emailToUsername(m.email)}{m.id === profile?.id ? ' (you)' : ''}</div>
                {m.full_name && m.full_name !== emailToUsername(m.email) && <div className="tiny faint">{m.full_name}</div>}
              </div>
              {m.id === profile?.id ? (
                <span className="badge neutral">{m.role === 'owner' ? 'Owner' : 'Front desk'}</span>
              ) : (
                <select className="select input-sm" style={{ width: 'auto' }} value={m.role ?? ''} onChange={(e) => setMemberRole(m, (e.target.value || null) as Role | null)} aria-label={`Access for ${emailToUsername(m.email)}`}>
                  <option value="staff">Front desk</option>
                  <option value="owner">Owner</option>
                  <option value="">No access</option>
                </select>
              )}
            </div>
          ))}
          {invites.map((i) => (
            <div key={i.email} className="list-row" style={{ minHeight: 56 }}>
              <div className="avatar">{emailToUsername(i.email).slice(0, 1).toUpperCase()}</div>
              <div className="grow">
                <div className="title">{emailToUsername(i.email)}</div>
                <div className="tiny faint">{i.full_name ? `${i.full_name} · ` : ''}hasn't created their login yet</div>
              </div>
              <span className="badge warn">{i.role === 'owner' ? 'Owner' : 'Front desk'} · invited</span>
              <button className="btn btn-ghost icon-btn" onClick={() => cancelInvite(i.email)} aria-label={`Cancel access for ${emailToUsername(i.email)}`}><IconTrash /></button>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function PasswordCard() {
  const toast = useToast()
  const [pw, setPw] = useState('')
  async function save() {
    if (pw.length < 8) return toast('Use at least 8 characters', true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    if (error) return toast(errMsg(error), true)
    setPw('')
    toast('Password changed')
  }
  return (
    <section className="card">
      <div className="card-head"><div><h2>Your password</h2></div></div>
      <div className="card-pad filters">
        <Field label="New password"><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
        <button className="btn" onClick={save}>Change password</button>
      </div>
    </section>
  )
}
