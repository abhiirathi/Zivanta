import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { IconArrowLeft, IconBox, IconClock, IconPlus, IconPrinter, IconSearch, IconTag, IconTrash } from '../components/icons'
import { PlanCard, RecordPlanModal, StartPlanModal } from '../components/Plans'
import { DeptChip, ErrorNote, Field, Loading, Modal, useToast } from '../components/ui'
import { useAuth } from '../lib/auth'
import { addDays, fmtDate, fmtTime, money, money2, qty, todayIST } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import { PAYMENT_MODES, deptName, itemLabel, type InventoryItem, type PaymentMode, type Plan, type PlanPayment, type PlanSitting, type Service, type Visit, type VisitItem } from '../lib/types'

export default function VisitDetail() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const toast = useToast()
  const { isOwner, settings, refreshRefs } = useAuth()
  const [visit, setVisit] = useState<Visit | null>(null)
  const [items, setItems] = useState<VisitItem[]>([])
  const [error, setError] = useState('')
  const [adding, setAdding] = useState<null | 'service' | 'product'>(null)
  const [editPay, setEditPay] = useState(false)
  const [plans, setPlans] = useState<Plan[]>([])
  const [planPays, setPlanPays] = useState<(PlanPayment & { treatment_plans?: { name: string; payment_type: string } | null })[]>([])
  const [doneHere, setDoneHere] = useState<(PlanSitting & { treatment_plans?: { name: string } | null })[]>([])
  const [startPlan, setStartPlan] = useState<Service | null>(null)
  const [recordPlan, setRecordPlan] = useState<Plan | null>(null)

  const load = useCallback(async () => {
    const [v, i, pp, ds] = await Promise.all([
      supabase.from('visits').select('*, patients(*)').eq('id', id!).maybeSingle(),
      supabase.from('visit_items').select('*').eq('visit_id', id!).order('created_at'),
      supabase.from('plan_payments').select('*, treatment_plans(name, payment_type)').eq('visit_id', id!).order('created_at'),
      supabase.from('plan_sittings').select('*, treatment_plans(name)').eq('done_visit_id', id!).order('seq'),
    ])
    if (v.error) setError(errMsg(v.error))
    else if (!v.data) setError('This visit was not found.')
    setVisit(v.data as Visit)
    setItems((i.data as VisitItem[]) ?? [])
    setPlanPays((pp.data as typeof planPays) ?? [])
    setDoneHere((ds.data as typeof doneHere) ?? [])
    if (v.data) {
      const { data } = await supabase.from('plan_overview').select('*').eq('patient_id', (v.data as Visit).patient_id).order('created_at', { ascending: false })
      setPlans((data as Plan[]) ?? [])
    }
  }, [id])

  useEffect(() => {
    load()
    if (params.get('new')) refreshRefs()
  }, [load, params, refreshRefs])

  // coming from a new slip with a multi-sitting treatment picked: open the plan set-up straight away
  const planParam = params.get('plan')
  useEffect(() => {
    if (!planParam) return
    supabase.from('services').select('*').eq('id', planParam).maybeSingle().then(({ data }) => {
      if (data) setStartPlan(data as Service)
      setParams({}, { replace: true })
    })
  }, [planParam, setParams])

  async function removeItem(it: VisitItem) {
    if (!window.confirm(`Remove ${it.name} from this visit?${it.kind === 'product' ? ' Stock will be added back.' : ''}`)) return
    const { error } = await supabase.from('visit_items').delete().eq('id', it.id)
    if (error) return toast(errMsg(error), true)
    toast('Removed')
    load()
  }

  async function deleteVisit() {
    if (!visit) return
    if (!window.confirm(`Delete slip ${visit.slip_no}? This removes the visit and its bill. Products sold on it go back into stock. This cannot be undone.`)) return
    const { error } = await supabase.from('visits').delete().eq('id', visit.id)
    if (error) return toast(errMsg(error), true)
    toast(`Slip ${visit.slip_no} deleted`)
    nav('/visits')
  }

  if (error) return <ErrorNote>{error}</ErrorNote>
  if (!visit) return <Loading />
  const pt = visit.patients!
  const services = items.filter((i) => i.kind === 'service')
  const products = items.filter((i) => i.kind === 'product')
  const touchedIds = new Set([...planPays.map((p) => p.plan_id), ...doneHere.map((d) => d.plan_id)])
  const shownPlans = plans.filter((p) => p.status === 'active' || touchedIds.has(p.id))
  const openBalance = plans.filter((p) => p.status === 'active').reduce((a, p) => a + Number(p.balance), 0)
  const planNext = plans.filter((p) => p.status === 'active' && p.next_due).map((p) => p.next_due!).sort()[0]
  const nextVisit = [visit.follow_up_date, planNext].filter(Boolean).sort()[0] as string | undefined

  return (
    <>
      <div className="page-head no-print">
        <div>
          <Link to="/" className="btn btn-ghost btn-sm back-link" style={{ marginLeft: -12, marginBottom: 6 }}>
            <IconArrowLeft /> Back
          </Link>
          <h1 className="row keep" style={{ gap: 10 }}>
            <span className="mono">{visit.slip_no}</span>
            <DeptChip dept={visit.dept} />
          </h1>
          <p className="sub">
            <Link to={`/patients/${pt.id}`}>{pt.name}</Link> · {fmtDate(visit.visit_date)}, {fmtTime(visit.created_at)}
          </p>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={() => setAdding('service')}>
            <IconTag /> Add treatment
          </button>
          <button className="btn" onClick={() => setAdding('product')}>
            <IconBox /> Add product
          </button>
          <button className="btn btn-primary" onClick={() => window.print()}>
            <IconPrinter /> Print slip
          </button>
        </div>
      </div>

      <div className="split">
        {/* Printable receipt */}
        <div className="receipt" id="receipt">
          <div className="receipt-head">
            <div>
              <div className="clinic">{settings?.clinic_name || 'Zivanta'}</div>
              <div style={{ fontSize: 12.5, color: '#444' }}>{settings?.tagline}</div>
              {settings?.address && <div style={{ fontSize: 12.5, color: '#444', marginTop: 4, whiteSpace: 'pre-line' }}>{settings.address}</div>}
              {(settings?.phone || settings?.email) && (
                <div style={{ fontSize: 12.5, color: '#444' }}>{[settings?.phone, settings?.email].filter(Boolean).join(' · ')}</div>
              )}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#555' }}>OPD slip · {deptName(visit.dept)}</div>
              <div className="mono" style={{ fontSize: 20, fontWeight: 700 }}>{visit.slip_no}</div>
              <div style={{ fontSize: 12.5, color: '#444' }}>{fmtDate(visit.visit_date)} · {fmtTime(visit.created_at)}</div>
              {settings?.gstin && <div style={{ fontSize: 11.5, color: '#555' }}>GSTIN {settings.gstin}</div>}
            </div>
          </div>
          <div className="receipt-meta">
            <div>Patient: <b>{pt.name}</b></div>
            <div>Age / Gender: <b>{[pt.age != null ? `${pt.age} yrs` : null, pt.gender].filter(Boolean).join(' / ') || '—'}</b></div>
            <div>Mobile: <b>{pt.phone || '—'}</b></div>
            <div>Doctor: <b>{visit.doctor_name || '—'}</b></div>
            {pt.address && <div style={{ gridColumn: '1 / -1' }}>Address: <b>{pt.address}</b></div>}
            {visit.chief_complaint && <div style={{ gridColumn: '1 / -1' }}>Complaint: <b>{visit.chief_complaint}</b></div>}
            {pt.allergies && <div style={{ gridColumn: '1 / -1' }}>Allergies: <b>{pt.allergies}</b></div>}
          </div>
          <table>
            <thead>
              <tr>
                <th>Particulars</th>
                <th className="num">Rate</th>
                <th className="num">Qty</th>
                <th className="num">Amount</th>
                <th className="no-print" style={{ width: 36 }} />
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Consultation</td>
                <td className="num">{money2(visit.consultation_fee)}</td>
                <td className="num">1</td>
                <td className="num">{money2(visit.consultation_fee)}</td>
                <td className="no-print" />
              </tr>
              {[...services, ...products].map((it) => (
                <tr key={it.id}>
                  <td>
                    {it.name}
                    {it.kind === 'product' && <span style={{ color: '#777', fontSize: 12 }}> · product</span>}
                    {Number(it.discount) > 0 && <div style={{ color: '#0a7d1c', fontSize: 12 }}>{money2(it.discount)} off</div>}
                  </td>
                  <td className="num">{money2(it.rate)}</td>
                  <td className="num">{qty(it.qty)}</td>
                  <td className="num">{money2(it.amount)}</td>
                  <td className="no-print">
                    <button className="btn btn-ghost icon-btn" onClick={() => removeItem(it)} aria-label={`Remove ${it.name}`}>
                      <IconTrash />
                    </button>
                  </td>
                </tr>
              ))}
              {planPays.map((p) => {
                const sits = doneHere.filter((d) => d.plan_id === p.plan_id).map((d) => d.name)
                const plan = plans.find((x) => x.id === p.plan_id)
                return (
                  <tr key={p.id}>
                    <td>
                      {p.treatment_plans?.name}
                      <span style={{ color: '#777', fontSize: 12 }}> · {p.treatment_plans?.payment_type === 'upfront' ? 'full payment' : 'installment'}{plan && Number(plan.discount) > 0 && p.treatment_plans?.payment_type === 'upfront' ? `, ${money2(plan.discount)} discount` : ''}</span>
                      {sits.length > 0 && <div style={{ color: '#555', fontSize: 12 }}>Done today: {sits.join(', ')}</div>}
                    </td>
                    <td className="num">{money2(p.amount)}</td>
                    <td className="num">1</td>
                    <td className="num">{money2(p.amount)}</td>
                    <td className="no-print" />
                  </tr>
                )
              })}
              {doneHere
                .filter((d) => !planPays.some((p) => p.plan_id === d.plan_id))
                .map((d) => (
                  <tr key={d.id}>
                    <td>
                      {d.treatment_plans?.name} <span style={{ color: '#777', fontSize: 12 }}> · {d.name} (sitting {d.seq})</span>
                    </td>
                    <td className="num">—</td>
                    <td className="num">1</td>
                    <td className="num">{money2(0)}</td>
                    <td className="no-print" />
                  </tr>
                ))}
            </tbody>
          </table>
          <div className="receipt-total">
            <span>Subtotal</span>
            <span className="num">{money2(Number(visit.consultation_fee) + Number(visit.services_total) + Number(visit.products_total))}</span>
            {Number(visit.discount) > 0 && (
              <>
                <span>Discount</span>
                <span className="num">− {money2(visit.discount)}</span>
              </>
            )}
            <span className="g">Total</span>
            <span className="g num">{money2(visit.total)}</span>
            <span style={{ color: '#555' }}>Payment</span>
            <span style={{ textAlign: 'right' }}>
              {visit.payment_status === 'paid' ? `Paid · ${visit.payment_mode}` : 'Pending'}
            </span>
          </div>
          {shownPlans.length > 0 && (
            <div className="receipt-plans">
              {shownPlans.map((p) => (
                <div key={p.id}>
                  <b>{p.name}</b>: {p.sittings_done} of {p.sittings_total} sittings done · paid {money2(p.paid)} of {money2(p.net)} · <b>remaining {money2(p.balance)}</b>
                </div>
              ))}
            </div>
          )}
          {nextVisit && <div className="receipt-next">Next visit: <b>{fmtDate(nextVisit)}</b></div>}
          <div className="receipt-foot">
            <span>{settings?.receipt_footer}</span>
            <span style={{ whiteSpace: 'nowrap' }}>Signature ____________</span>
          </div>
        </div>

        <aside className="stack no-print">
          <div className="card card-pad stack">
            <div className="row between">
              <h2>Bill</h2>
              {visit.payment_status === 'paid' ? <span className="badge good">Paid · {visit.payment_mode}</span> : <span className="badge warn">Payment pending</span>}
            </div>
            <div className="totals">
              <span className="muted">Consultation</span>
              <span className="num right">{money(visit.consultation_fee)}</span>
              <span className="muted">Treatments</span>
              <span className="num right">{money(visit.services_total)}</span>
              <span className="muted">Products</span>
              <span className="num right">{money(visit.products_total)}</span>
              {Number(visit.plan_total) > 0 && (
                <>
                  <span className="muted">Treatment plan payments</span>
                  <span className="num right">{money(visit.plan_total)}</span>
                </>
              )}
              {Number(visit.discount) > 0 && (
                <>
                  <span className="muted">Discount</span>
                  <span className="num right">− {money(visit.discount)}</span>
                </>
              )}
              <span className="grand">Total</span>
              <span className="grand num right">{money(visit.total)}</span>
            </div>
            <button className="btn btn-block" onClick={() => setEditPay(true)}>
              Edit payment, discount or details
            </button>
            {visit.payment_status === 'pending' && (
              <button
                className="btn btn-primary btn-block"
                onClick={async () => {
                  const { error } = await supabase.from('visits').update({ payment_status: 'paid' }).eq('id', visit.id)
                  if (error) return toast(errMsg(error), true)
                  toast('Marked as paid')
                  load()
                }}
              >
                Mark as paid ({visit.payment_mode})
              </button>
            )}
          </div>

          {shownPlans.length > 0 && (
            <div className="card card-pad stack">
              <div className="row between">
                <h3>Treatment plans</h3>
                {openBalance > 0 && <span className="badge warn">{money(openBalance)} remaining</span>}
              </div>
              {shownPlans.map((p) => (
                <PlanCard
                  key={p.id}
                  plan={p}
                  action={
                    p.status === 'active' && (
                      <button className="btn btn-sm btn-block" onClick={() => setRecordPlan(p)}>
                        {p.next_name ? 'Record sitting or payment' : 'Take payment'}
                      </button>
                    )
                  }
                />
              ))}
            </div>
          )}

          <div className="card card-pad stack">
            <div className="row between">
              <h3>Follow-up</h3>
              {visit.follow_up_date && <span className="badge neutral"><IconClock /> {fmtDate(visit.follow_up_date)}</span>}
            </div>
            <FollowUpPicker visit={visit} onSaved={load} />
          </div>

          <div className="card card-pad stack">
            <h3>Patient</h3>
            <dl className="kv">
              <dt>Name</dt>
              <dd><Link to={`/patients/${pt.id}`}>{pt.name}</Link></dd>
              <dt>Mobile</dt>
              <dd>{pt.phone ? <a href={`tel:${pt.phone}`}>{pt.phone}</a> : '—'}</dd>
              <dt>Medical history</dt>
              <dd>{pt.medical_history || '—'}</dd>
              {visit.notes && (
                <>
                  <dt>Visit notes</dt>
                  <dd>{visit.notes}</dd>
                </>
              )}
            </dl>
            <Link className="btn btn-sm" to={`/new?patient=${pt.id}`}>
              <IconPlus /> New slip for this patient
            </Link>
          </div>

          {isOwner && (
            <button className="btn btn-danger" onClick={deleteVisit}>
              <IconTrash /> Delete this slip
            </button>
          )}
        </aside>
      </div>

      {adding && (
        <AddItemModal
          kind={adding}
          visit={visit}
          onClose={() => setAdding(null)}
          onAdded={() => { setAdding(null); load() }}
          onPlan={(svc) => {
            setAdding(null)
            const ongoing = plans.find((p) => p.status === 'active' && p.service_id === svc.id)
            if (ongoing && window.confirm(`${svc.name} is already in progress (${ongoing.sittings_done} of ${ongoing.sittings_total} sittings, ${money(ongoing.balance)} remaining).\n\nOK: record the next sitting on that plan.\nCancel: start a new plan.`)) setRecordPlan(ongoing)
            else setStartPlan(svc)
          }}
        />
      )}
      {startPlan && <StartPlanModal service={startPlan} visit={visit} onClose={() => setStartPlan(null)} onDone={() => { setStartPlan(null); load() }} />}
      {recordPlan && <RecordPlanModal plan={recordPlan} visit={visit} onClose={() => setRecordPlan(null)} onDone={() => { setRecordPlan(null); load() }} />}
      {editPay && <EditVisitModal visit={visit} onClose={() => setEditPay(false)} onSaved={() => { setEditPay(false); load() }} />}
    </>
  )
}

function AddItemModal({ kind, visit, onClose, onAdded, onPlan }: { kind: 'service' | 'product'; visit: Visit; onClose: () => void; onAdded: () => void; onPlan: (s: Service) => void }) {
  const toast = useToast()
  const [services, setServices] = useState<Service[]>([])
  const [products, setProducts] = useState<InventoryItem[]>([])
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Service | InventoryItem | null>(null)
  const [rate, setRate] = useState('')
  const [count, setCount] = useState('1')
  const [discMode, setDiscMode] = useState<'amount' | 'percent'>('percent')
  const [disc, setDisc] = useState('')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (kind === 'service') {
      supabase.from('services').select('*').eq('dept', visit.dept).eq('active', true).order('name').then(({ data }) => { setServices((data as Service[]) ?? []); setLoaded(true) })
    } else {
      supabase
        .from('inventory_items')
        .select('*')
        .eq('active', true)
        .or(`dept.eq.${visit.dept},dept.is.null`)
        .order('name')
        .then(({ data }) => { setProducts((data as InventoryItem[]) ?? []); setLoaded(true) })
    }
  }, [kind, visit.dept])

  const list = useMemo(() => {
    const src: (Service | InventoryItem)[] = kind === 'service' ? services : products
    const s = q.trim().toLowerCase()
    return s
      ? src.filter((x) => x.name.toLowerCase().includes(s) || (x.category ?? '').toLowerCase().includes(s) || ('brand' in x && (x.brand ?? '').toLowerCase().includes(s)))
      : src
  }, [kind, services, products, q])

  const gross = (Number(rate) || 0) * (Number(count) || 0)
  const rawOff = discMode === 'percent' ? (gross * (Number(disc) || 0)) / 100 : Number(disc) || 0
  const off = Math.round(Math.min(Math.max(rawOff, 0), gross) * 100) / 100
  const net = Math.round((gross - off) * 100) / 100

  function choose(x: Service | InventoryItem) {
    if ('sittings' in x && x.sittings > 1) return onPlan(x)
    setSel(x)
    setRate(String('rate' in x ? x.rate : x.sale_price))
    setCount('1')
    setDisc('')
  }

  async function add() {
    if (!sel) return
    const n = Number(count)
    if (!(n > 0)) return toast('Quantity must be more than 0', true)
    if ('stock_qty' in sel && n > Number(sel.stock_qty) && !window.confirm(`Only ${qty(sel.stock_qty)} ${sel.unit} in stock. Add anyway? Stock will go negative.`)) return
    setBusy(true)
    const { error } = await supabase.from('visit_items').insert({
      visit_id: visit.id,
      kind,
      service_id: kind === 'service' ? sel.id : null,
      item_id: kind === 'product' ? sel.id : null,
      name: 'brand' in sel ? itemLabel(sel) : sel.name,
      rate: Number(rate) || 0,
      qty: n,
      discount: off,
    })
    setBusy(false)
    if (error) return toast(errMsg(error), true)
    toast(`${'brand' in sel ? itemLabel(sel) : sel.name} added${off > 0 ? ` with ${money(off)} off` : ''}`)
    onAdded()
  }

  return (
    <Modal
      title={kind === 'service' ? 'Add treatment' : 'Add product sold'}
      onClose={onClose}
      footer={
        sel && (
          <>
            <button className="btn" onClick={() => setSel(null)}>Back</button>
            <button className="btn btn-primary" onClick={add} disabled={busy}>
              {busy ? 'Adding…' : `Add · ${money(net)}`}
            </button>
          </>
        )
      }
    >
      {sel ? (
        <div className="stack">
          <div className="picked">
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600 }}>{'brand' in sel ? itemLabel(sel) : sel.name}</div>
              <div className="small muted">
                {'stock_qty' in sel ? `${qty(sel.stock_qty)} ${sel.unit} in stock` : sel.category || deptName(sel.dept)}
              </div>
            </div>
          </div>
          <div className="form-grid">
            <Field label="Rate (₹)" hint="can be changed for this patient" className="col-3">
              <input className="input num" type="number" min={0} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
            <Field label={kind === 'product' && 'unit' in sel ? `Quantity (${sel.unit})` : 'Quantity / sittings'} className="col-3">
              <input className="input num" type="number" min={1} step="any" inputMode="decimal" value={count} onChange={(e) => setCount(e.target.value)} autoFocus />
            </Field>
            <div className="field col-6">
              <span>Discount <span className="hint">· optional</span></span>
              <div className="disc-row">
                <div className="seg" role="group" aria-label="Discount type">
                  <button type="button" className={discMode === 'percent' ? 'on' : ''} onClick={() => setDiscMode('percent')}>%</button>
                  <button type="button" className={discMode === 'amount' ? 'on' : ''} onClick={() => setDiscMode('amount')}>₹</button>
                </div>
                <input
                  className="input num"
                  type="number"
                  min={0}
                  max={discMode === 'percent' ? 100 : undefined}
                  step="any"
                  inputMode="decimal"
                  placeholder={discMode === 'percent' ? 'e.g. 10' : 'e.g. 100'}
                  value={disc}
                  onChange={(e) => setDisc(e.target.value)}
                  aria-label={discMode === 'percent' ? 'Discount percent' : 'Discount in rupees'}
                />
                {discMode === 'percent' && (
                  <div className="disc-quick">
                    {[5, 10, 15, 20].map((p) => (
                      <button key={p} type="button" className={Number(disc) === p ? 'chip on' : 'chip'} onClick={() => setDisc(String(p))}>{p}%</button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="totals">
            <span className="muted">{qty(Number(count) || 0)} × {money(Number(rate) || 0)}</span>
            <span className="num right">{money(gross)}</span>
            {off > 0 && (
              <>
                <span className="muted">Discount{discMode === 'percent' && Number(disc) ? ` (${Number(disc)}%)` : ''}</span>
                <span className="num right" style={{ color: 'var(--good)' }}>− {money(off)}</span>
              </>
            )}
            <span className="grand">Line total</span>
            <span className="grand num right">{money(net)}</span>
          </div>
        </div>
      ) : (
        <div className="stack">
          <div style={{ position: 'relative' }}>
            <IconSearch style={{ position: 'absolute', left: 12, top: 13, color: 'var(--ink-3)' }} />
            <input className="input" style={{ paddingLeft: 38 }} placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          </div>
          {!loaded ? (
            <Loading />
          ) : list.length === 0 ? (
            <p className="muted small" style={{ padding: 12 }}>
              {kind === 'service'
                ? `No ${deptName(visit.dept)} services found. Add them under Services & rates.`
                : 'No matching products. Add them under Inventory.'}
            </p>
          ) : (
            <div className="picker">
              {list.map((x) => (
                <button key={x.id} className="pick-row" onClick={() => choose(x)}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 550 }}>{'brand' in x ? itemLabel(x) : x.name}</div>
                    <div className="small muted">
                      {'sittings' in x && x.sittings > 1 && <span className="badge neutral" style={{ marginRight: 6 }}>{x.sittings} sittings · plan</span>}
                      {'stock_qty' in x ? (
                        <span style={{ color: Number(x.stock_qty) <= Number(x.reorder_level) ? 'var(--bad)' : undefined }}>
                          {qty(x.stock_qty)} {x.unit} in stock
                        </span>
                      ) : (
                        x.category || ''
                      )}
                    </div>
                  </div>
                  <span className="num" style={{ fontWeight: 600 }}>{money('rate' in x ? x.rate : x.sale_price)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

function EditVisitModal({ visit, onClose, onSaved }: { visit: Visit; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const { doctors } = useAuth()
  const [f, setF] = useState({
    payment_mode: visit.payment_mode as PaymentMode,
    payment_status: visit.payment_status,
    discount: String(visit.discount ?? 0),
    consultation_fee: String(visit.consultation_fee ?? 0),
    doctor_name: visit.doctor_name ?? '',
    chief_complaint: visit.chief_complaint ?? '',
    notes: visit.notes ?? '',
  })
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    const { error } = await supabase
      .from('visits')
      .update({
        payment_mode: f.payment_mode,
        payment_status: f.payment_status,
        discount: Number(f.discount) || 0,
        consultation_fee: Number(f.consultation_fee) || 0,
        doctor_name: f.doctor_name.trim() || null,
        chief_complaint: f.chief_complaint.trim() || null,
        notes: f.notes.trim() || null,
      })
      .eq('id', visit.id)
    setBusy(false)
    if (error) return toast(errMsg(error), true)
    toast('Saved')
    onSaved()
  }

  return (
    <Modal
      title={`Edit ${visit.slip_no}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </>
      }
    >
      <div className="form-grid">
        <div className="field col-6">
          <span>Payment mode</span>
          <div className="seg">
            {PAYMENT_MODES.map((m) => (
              <button type="button" key={m} className={f.payment_mode === m ? 'on' : ''} onClick={() => setF({ ...f, payment_mode: m })}>{m}</button>
            ))}
          </div>
        </div>
        <div className="field col-6">
          <span>Status</span>
          <div className="seg">
            <button type="button" className={f.payment_status === 'paid' ? 'on' : ''} onClick={() => setF({ ...f, payment_status: 'paid' })}>Paid</button>
            <button type="button" className={f.payment_status === 'pending' ? 'on' : ''} onClick={() => setF({ ...f, payment_status: 'pending' })}>Pending</button>
          </div>
        </div>
        <Field label="Consultation fee (₹)" className="col-3">
          <input className="input num" type="number" min={0} value={f.consultation_fee} onChange={(e) => setF({ ...f, consultation_fee: e.target.value })} />
        </Field>
        <Field label="Discount (₹)" className="col-3">
          <input className="input num" type="number" min={0} value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} />
        </Field>
        <Field label="Doctor" className="col-6">
          <input className="input" list="doc-edit" value={f.doctor_name} onChange={(e) => setF({ ...f, doctor_name: e.target.value })} />
          <datalist id="doc-edit">
            {doctors.filter((d) => d.dept === visit.dept && d.active).map((d) => <option key={d.id} value={d.name} />)}
          </datalist>
        </Field>
        <Field label="Chief complaint" className="col-6">
          <input className="input" value={f.chief_complaint} onChange={(e) => setF({ ...f, chief_complaint: e.target.value })} />
        </Field>
        <Field label="Visit notes" className="col-6">
          <textarea className="textarea" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </Field>
      </div>
    </Modal>
  )
}

function FollowUpPicker({ visit, onSaved }: { visit: Visit; onSaved: () => void }) {
  const toast = useToast()
  const [date, setDate] = useState(visit.follow_up_date ?? '')
  const [busy, setBusy] = useState(false)
  async function save(value: string | null) {
    setBusy(true)
    const { error } = await supabase.from('visits').update({ follow_up_date: value }).eq('id', visit.id)
    setBusy(false)
    if (error) return toast(errMsg(error), true)
    toast(value ? `Follow-up set for ${fmtDate(value)}` : 'Follow-up removed')
    onSaved()
  }
  const quick = [
    { label: '1 week', d: addDays(todayIST(), 7) },
    { label: '2 weeks', d: addDays(todayIST(), 14) },
    { label: '1 month', d: addDays(todayIST(), 30) },
  ]
  return (
    <>
      <div className="disc-quick">
        {quick.map((q) => (
          <button key={q.label} type="button" className={date === q.d ? 'chip on' : 'chip'} onClick={() => setDate(q.d)}>
            {q.label}
          </button>
        ))}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
        <input className="input input-sm" type="date" min={todayIST()} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Follow-up date" />
        <button className="btn btn-sm" disabled={busy || date === (visit.follow_up_date ?? '')} onClick={() => save(date || null)}>
          Save
        </button>
      </div>
      {visit.follow_up_date && (
        <button className="btn btn-sm btn-ghost" onClick={() => { setDate(''); save(null) }}>
          Remove follow-up
        </button>
      )}
    </>
  )
}
