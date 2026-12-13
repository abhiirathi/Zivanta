import { useCallback, useEffect, useMemo, useState } from 'react'
import { IconEdit, IconPlus, IconSearch, IconTag } from '../components/icons'
import { Empty, ErrorNote, Field, Loading, Modal, useToast } from '../components/ui'
import { useAuth } from '../lib/auth'
import { money } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import { DEPTS, splitStages, type Dept, type Service, type Stage } from '../lib/types'

export default function Services() {
  const { isOwner } = useAuth()
  const [dept, setDept] = useState<Dept>('dental')
  const [rows, setRows] = useState<Service[] | null>(null)
  const [q, setQ] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [editing, setEditing] = useState<Service | 'new' | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('services').select('*').order('category', { nullsFirst: false }).order('name')
    if (error) setError(errMsg(error))
    setRows((data as Service[]) ?? [])
  }, [])
  useEffect(() => { load() }, [load])

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (rows ?? []).filter((r) => r.dept === dept && (showInactive || r.active) && (!s || r.name.toLowerCase().includes(s) || (r.category ?? '').toLowerCase().includes(s)))
  }, [rows, dept, q, showInactive])

  const counts = (d: Dept) => (rows ?? []).filter((r) => r.dept === d && r.active).length

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Services & rates</h1>
          <p className="sub">The treatment chart for each department. {isOwner ? 'Rates can be changed any time; old bills keep the rate they were made with.' : 'Only the owner can change rates.'}</p>
        </div>
        {isOwner && (
          <div className="head-actions">
            <button className="btn btn-primary" onClick={() => setEditing('new')}><IconPlus /> Add service</button>
          </div>
        )}
      </div>

      <div className="filters" style={{ marginBottom: 16 }}>
        <div className="seg seg-lg" role="group" aria-label="Department">
          {DEPTS.map((d) => (
            <button key={d.code} className={dept === d.code ? 'on' : ''} onClick={() => setDept(d.code)}>
              <span className={`dot ${d.code}`} style={{ width: 9, height: 9, borderRadius: 9, display: 'inline-block' }} />
              {d.name} <span className="faint">{counts(d.code)}</span>
            </button>
          ))}
        </div>
        <div style={{ position: 'relative', flex: '1 1 200px' }}>
          <IconSearch style={{ position: 'absolute', left: 12, top: 13, color: 'var(--ink-3)' }} />
          <input className="input" style={{ paddingLeft: 38 }} placeholder="Search services" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <label className="row small muted" style={{ gap: 6, minHeight: 44 }}>
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show hidden
        </label>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="card">
        {!rows ? <Loading /> : list.length === 0 ? (
          <Empty icon={<IconTag />} title="No services yet">
            {isOwner ? 'Add treatments like root canal, scaling, PRP or chemical peel with their rates.' : 'Ask the owner to add the service chart.'}
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Service</th>
                  <th className="hide-sm">Category</th>
                  <th className="num">Rate</th>
                  {isOwner && <th style={{ width: 60 }} />}
                </tr>
              </thead>
              <tbody>
                {list.map((s) => (
                  <tr key={s.id} style={!s.active ? { opacity: 0.55 } : undefined}>
                    <td>
                      <div className="primary">{s.name}</div>
                      {s.sittings > 1 && <span className="badge neutral" title={(s.stages ?? []).map((x) => `${x.name} ${money(x.price)}`).join(' · ')}>{s.sittings} sittings</span>}
                      {!s.active && <span className="badge neutral">Hidden</span>}
                      <div className="tiny faint show-sm">{s.category}</div>
                    </td>
                    <td className="hide-sm muted">{s.category || '—'}</td>
                    <td className="num" style={{ fontWeight: 600 }}>{money(s.rate)}</td>
                    {isOwner && (
                      <td>
                        <button className="btn btn-ghost icon-btn" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}><IconEdit /></button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <ServiceModal
          service={editing === 'new' ? null : editing}
          dept={dept}
          categories={[...new Set((rows ?? []).filter((r) => r.dept === dept && r.category).map((r) => r.category!))]}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load() }}
        />
      )}
    </>
  )
}

function ServiceModal({ service, dept, categories, onClose, onSaved }: { service: Service | null; dept: Dept; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [f, setF] = useState({
    dept: service?.dept ?? dept,
    name: service?.name ?? '',
    category: service?.category ?? '',
    rate: service?.rate?.toString() ?? '',
    active: service?.active ?? true,
  })
  const [multi, setMulti] = useState((service?.sittings ?? 1) > 1)
  const [stages, setStages] = useState<Stage[]>(() =>
    service && service.sittings > 1 ? (service.stages?.length ? service.stages : splitStages(Number(service.rate) || 0, service.sittings)) : [],
  )
  const [busy, setBusy] = useState(false)
  const stageTotal = stages.reduce((a, x) => a + (Number(x.price) || 0), 0)

  function turnMulti(on: boolean) {
    setMulti(on)
    if (on && stages.length < 2) setStages(splitStages(Number(f.rate) || 0, 3))
    if (!on) setF({ ...f, rate: String(stageTotal || f.rate) })
  }
  function setCount(n: number) {
    const count = Math.min(Math.max(n, 2), 30)
    const names = stages.map((x) => x.name)
    setStages(splitStages(stageTotal, count, names.slice(0, count)))
  }
  function setStage(i: number, patch: Partial<Stage>) {
    setStages(stages.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  }

  async function save() {
    if (!f.name.trim()) return toast('Service name is required', true)
    if (!multi && (f.rate === '' || Number(f.rate) < 0)) return toast('Enter a valid rate', true)
    if (multi && stages.some((x) => !x.name.trim() || Number(x.price) < 0)) return toast('Give every sitting a name and a price', true)
    setBusy(true)
    const clean = stages.map((x) => ({ name: x.name.trim(), price: Number(x.price) || 0 }))
    const payload = {
      dept: f.dept,
      name: f.name.trim(),
      category: f.category.trim() || null,
      rate: multi ? stageTotal : Number(f.rate),
      sittings: multi ? clean.length : 1,
      stages: multi ? clean : [],
      active: f.active,
    }
    const { error } = service
      ? await supabase.from('services').update(payload).eq('id', service.id)
      : await supabase.from('services').insert(payload)
    setBusy(false)
    if (error) return toast(errMsg(error), true)
    toast(service ? 'Service updated' : 'Service added')
    onSaved()
  }

  async function remove() {
    if (!service) return
    if (!window.confirm(`Delete ${service.name}? Past bills keep it. If it was ever billed, hide it instead.`)) return
    const { error } = await supabase.from('services').delete().eq('id', service.id)
    if (error) return toast(errMsg(error), true)
    toast('Service deleted')
    onSaved()
  }

  return (
    <Modal
      title={service ? 'Edit service' : 'Add service'}
      onClose={onClose}
      footer={
        <>
          {service && <button className="btn btn-danger" style={{ marginRight: 'auto' }} onClick={remove}>Delete</button>}
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </>
      }
    >
      <div className="form-grid">
        <div className="field col-6">
          <span>Department</span>
          <div className="seg">
            {DEPTS.map((d) => (
              <button type="button" key={d.code} className={f.dept === d.code ? 'on' : ''} onClick={() => setF({ ...f, dept: d.code })}>{d.name}</button>
            ))}
          </div>
        </div>
        <Field label="Service name" className="col-6">
          <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Root canal treatment" autoFocus />
        </Field>
        <Field label="Category" hint="optional" className="col-3">
          <input className="input" list="svc-cats" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder={f.dept === 'dental' ? 'e.g. Endodontics' : 'e.g. Hair'} />
          <datalist id="svc-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <div className="field col-3">
          <span>Visits needed</span>
          <div className="seg">
            <button type="button" className={!multi ? 'on' : ''} onClick={() => turnMulti(false)}>Single visit</button>
            <button type="button" className={multi ? 'on' : ''} onClick={() => turnMulti(true)}>Multiple sittings</button>
          </div>
        </div>
        {!multi ? (
          <Field label="Rate (₹)" className="col-6">
            <input className="input num" type="number" min={0} inputMode="decimal" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} />
          </Field>
        ) : (
          <div className="field col-6">
            <span>Price breakdown</span>
            <div className="stage-head">
              <label className="row small" style={{ gap: 8 }}>
                Sittings
                <input className="input input-sm num" style={{ width: 72 }} type="number" min={2} max={30} value={stages.length} onChange={(e) => setCount(Number(e.target.value))} />
              </label>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setStages(splitStages(stageTotal, stages.length, stages.map((x) => x.name)))}>Split total evenly</button>
            </div>
            <div className="stage-list">
              {stages.map((x, i) => (
                <div key={i} className="stage-row">
                  <span className="install-step-n">{i + 1}</span>
                  <input className="input input-sm" value={x.name} onChange={(e) => setStage(i, { name: e.target.value })} placeholder={`Sitting ${i + 1}`} aria-label={`Sitting ${i + 1} name`} />
                  <input className="input input-sm num" type="number" min={0} inputMode="decimal" value={x.price} onChange={(e) => setStage(i, { price: Number(e.target.value) })} aria-label={`Sitting ${i + 1} price`} />
                </div>
              ))}
            </div>
            <div className="row between" style={{ marginTop: 4 }}>
              <span className="small muted">Treatment total</span>
              <b className="num" style={{ fontSize: 17 }}>{money(stageTotal)}</b>
            </div>
          </div>
        )}
        <label className="row col-6 small" style={{ gap: 8, minHeight: 44 }}>
          <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
          Show at the front desk (untick to hide without deleting)
        </label>
      </div>
    </Modal>
  )
}
