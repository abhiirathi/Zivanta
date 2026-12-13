import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { addDays, fmtDate, money, todayIST } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import { PAYMENT_MODES, splitStages, type PaymentMode, type PaymentType, type Plan, type PlanPayment, type PlanSitting, type Service, type Stage, type Visit } from '../lib/types'
import { IconCheck, IconClock } from './icons'
import { Field, Loading, Modal, useToast } from './ui'

const num = (v: string | number) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function ModePicker({ value, onChange }: { value: PaymentMode; onChange: (m: PaymentMode) => void }) {
  return (
    <div className="seg" role="group" aria-label="Payment mode">
      {PAYMENT_MODES.map((m) => (
        <button type="button" key={m} className={value === m ? 'on' : ''} onClick={() => onChange(m)}>
          {m}
        </button>
      ))}
    </div>
  )
}

function Sum({ rows }: { rows: [ReactNode, ReactNode, ('good' | 'grand' | 'warn')?][] }) {
  return (
    <div className="totals">
      {rows.map(([a, b, tone], i) => (
        <span key={i} style={{ display: 'contents' }}>
          <span className={tone === 'grand' ? 'grand' : 'muted'}>{a}</span>
          <span className={`num right ${tone === 'grand' ? 'grand' : ''}`} style={{ color: tone === 'good' ? 'var(--good)' : tone === 'warn' ? 'var(--warn)' : undefined }}>
            {b}
          </span>
        </span>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Start a plan for a multi-sitting treatment                          */
/* ------------------------------------------------------------------ */

export function StartPlanModal({ service, visit, onClose, onDone }: { service: Service; visit: Visit; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [stages, setStages] = useState<Stage[]>(() =>
    service.stages?.length ? service.stages.map((s) => ({ ...s })) : splitStages(Number(service.rate) || 0, Math.max(service.sittings, 2)),
  )
  const total = stages.reduce((a, s) => a + num(s.price), 0)
  const [type, setType] = useState<PaymentType>('upfront')
  const [discount, setDiscount] = useState('')
  const [payNow, setPayNow] = useState(String(stages[0]?.price ?? 0))
  const [mode, setMode] = useState<PaymentMode>(visit.payment_mode)
  const [firstDone, setFirstDone] = useState(true)
  const [nextDue, setNextDue] = useState(addDays(todayIST(), 7))
  const [busy, setBusy] = useState(false)

  const disc = Math.min(Math.max(num(discount), 0), total)
  const net = total - disc
  const paying = type === 'upfront' ? net : Math.min(Math.max(num(payNow), 0), total)
  const remaining = (type === 'upfront' ? net : total) - paying
  const nextName = stages[firstDone ? 1 : 0]?.name

  async function start() {
    if (stages.some((s) => !s.name.trim())) return toast('Give every sitting a name', true)
    if (type === 'installments' && num(payNow) > total) return toast('Paying today is more than the treatment total', true)
    setBusy(true)
    const { error } = await supabase.rpc('start_treatment_plan', {
      p_visit: visit.id,
      p_service: service.id,
      p_name: service.name,
      p_stages: stages.map((s) => ({ name: s.name.trim(), price: num(s.price) })),
      p_payment_type: type,
      p_discount: type === 'upfront' ? disc : 0,
      p_pay: paying,
      p_mode: mode,
      p_first_done: firstDone,
      p_next_due: nextName && nextDue ? nextDue : null,
    })
    setBusy(false)
    if (error) return toast(errMsg(error), true)
    toast(`${service.name} plan started${paying > 0 ? ` · ${money(paying)} collected` : ''}`)
    onDone()
  }

  return (
    <Modal
      title={`Start treatment plan`}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={start} disabled={busy}>
            {busy ? 'Saving…' : paying > 0 ? `Start plan · collect ${money(paying)}` : 'Start plan'}
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="picked">
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600 }}>{service.name}</div>
            <div className="small muted">{stages.length} sittings · {money(total)} in total</div>
          </div>
        </div>

        <div className="field">
          <span>Price breakdown</span>
          <div className="stage-list">
            {stages.map((s, i) => (
              <div key={i} className="stage-row">
                <span className="install-step-n">{i + 1}</span>
                <input className="input input-sm" value={s.name} onChange={(e) => setStages(stages.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} aria-label={`Sitting ${i + 1} name`} />
                <input className="input input-sm num" type="number" min={0} inputMode="decimal" value={s.price} onChange={(e) => setStages(stages.map((x, j) => (j === i ? { ...x, price: num(e.target.value) } : x)))} aria-label={`Sitting ${i + 1} price`} />
              </div>
            ))}
          </div>
          <span className="hint">Prices can be changed for this patient. The service chart stays the same.</span>
        </div>

        <div className="field">
          <span>How will the patient pay?</span>
          <div className="pay-choice">
            <button type="button" className={type === 'upfront' ? 'on' : ''} onClick={() => setType('upfront')}>
              <strong>Full payment now</strong>
              <small>Pay the whole treatment today, with a discount if you give one</small>
            </button>
            <button type="button" className={type === 'installments' ? 'on' : ''} onClick={() => setType('installments')}>
              <strong>Installments</strong>
              <small>Pay part now and the rest over the coming visits</small>
            </button>
          </div>
        </div>

        {type === 'upfront' ? (
          <div className="form-grid">
            <Field label="Discount (₹)" hint="optional, taken off the total" className="col-3">
              <input className="input num" type="number" min={0} inputMode="decimal" placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </Field>
            <div className="field col-3">
              <span>Payment mode</span>
              <ModePicker value={mode} onChange={setMode} />
            </div>
          </div>
        ) : (
          <div className="form-grid">
            <Field label="Paying today (₹)" className="col-3">
              <input className="input num" type="number" min={0} inputMode="decimal" value={payNow} onChange={(e) => setPayNow(e.target.value)} />
            </Field>
            <div className="field col-3">
              <span>Payment mode</span>
              <ModePicker value={mode} onChange={setMode} />
            </div>
            <div className="disc-quick col-6">
              {stages[0] && <button type="button" className="chip" onClick={() => setPayNow(String(stages[0].price))}>1st sitting {money(stages[0].price)}</button>}
              <button type="button" className="chip" onClick={() => setPayNow(String(Math.round(total / 2)))}>Half {money(Math.round(total / 2))}</button>
              <button type="button" className="chip" onClick={() => setPayNow('0')}>Nothing today</button>
            </div>
          </div>
        )}

        <Sum
          rows={[
            ['Treatment total', money(total)],
            ...(type === 'upfront' && disc > 0 ? ([[`Discount`, `− ${money(disc)}`, 'good']] as [ReactNode, ReactNode, 'good'][]) : []),
            [type === 'upfront' ? 'Pay now' : 'Paying today', money(paying), 'grand'],
            ['Remaining after today', money(remaining), remaining > 0 ? 'warn' : undefined],
          ]}
        />

        <div className="form-grid">
          <label className="check col-6">
            <input type="checkbox" checked={firstDone} onChange={(e) => setFirstDone(e.target.checked)} />
            <span>
              <b>{stages[0]?.name || 'Sitting 1'}</b> is done today
            </span>
          </label>
          {nextName && (
            <Field label={`Follow-up: ${nextName}`} hint="next appointment" className="col-6">
              <input className="input" type="date" min={todayIST()} value={nextDue} onChange={(e) => setNextDue(e.target.value)} />
            </Field>
          )}
        </div>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Record a sitting and/or an installment on a later visit             */
/* ------------------------------------------------------------------ */

export function RecordPlanModal({ plan, visit, onClose, onDone }: { plan: Plan; visit: Visit; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [sittings, setSittings] = useState<PlanSitting[] | null>(null)
  const [markDone, setMarkDone] = useState(plan.next_seq != null)
  const [pay, setPay] = useState('')
  const [mode, setMode] = useState<PaymentMode>(visit.payment_mode)
  const [nextDue, setNextDue] = useState(addDays(todayIST(), 7))
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase
      .from('plan_sittings')
      .select('*')
      .eq('plan_id', plan.id)
      .order('seq')
      .then(({ data }) => {
        const rows = (data as PlanSitting[]) ?? []
        setSittings(rows)
        const next = rows.find((s) => !s.done_at)
        const suggested = plan.payment_type === 'installments' && next ? Math.min(Number(next.price), Number(plan.balance)) : Number(plan.balance)
        setPay(String(Math.max(suggested, 0)))
      })
  }, [plan])

  const pending = (sittings ?? []).filter((s) => !s.done_at)
  const next = pending[0]
  const after = markDone ? pending[1] : pending[0]
  const amount = Math.min(Math.max(num(pay), 0), Number(plan.balance))
  const left = Number(plan.balance) - amount

  async function save() {
    if (num(pay) > Number(plan.balance) + 0.001) return toast(`Only ${money(plan.balance)} is left to pay`, true)
    if (!markDone && amount <= 0 && !after) return onClose()
    setBusy(true)
    const { error } = await supabase.rpc('record_plan_visit', {
      p_plan: plan.id,
      p_visit: visit.id,
      p_mark_done: markDone && !!next,
      p_next_due: after && nextDue ? nextDue : null,
      p_pay: amount,
      p_mode: mode,
    })
    setBusy(false)
    if (error) return toast(errMsg(error), true)
    toast(left <= 0 ? `${plan.name}: fully paid` : `${plan.name}: ${money(left)} remaining`)
    onDone()
  }

  return (
    <Modal
      title={plan.name}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={busy || !sittings}>
            {busy ? 'Saving…' : amount > 0 ? `Save · collect ${money(amount)}` : 'Save'}
          </button>
        </>
      }
    >
      {!sittings ? (
        <Loading />
      ) : (
        <div className="stack">
          <SittingSteps sittings={sittings} highlight={markDone ? next?.id : undefined} />
          {next ? (
            <label className="check">
              <input type="checkbox" checked={markDone} onChange={(e) => setMarkDone(e.target.checked)} />
              <span>
                <b>{next.name}</b> is done today <span className="muted">(sitting {next.seq} of {sittings.length})</span>
              </span>
            </label>
          ) : (
            <div className="notice info"><IconCheck /><div>All sittings are done.</div></div>
          )}

          {Number(plan.balance) > 0 ? (
            <div className="form-grid">
              <Field label={plan.payment_type === 'installments' ? 'Installment today (₹)' : 'Payment today (₹)'} className="col-3">
                <input className="input num" type="number" min={0} max={Number(plan.balance)} inputMode="decimal" value={pay} onChange={(e) => setPay(e.target.value)} />
              </Field>
              <div className="field col-3">
                <span>Payment mode</span>
                <ModePicker value={mode} onChange={setMode} />
              </div>
              <div className="disc-quick col-6">
                {next && Number(next.price) <= Number(plan.balance) && <button type="button" className="chip" onClick={() => setPay(String(next.price))}>This sitting {money(next.price)}</button>}
                <button type="button" className="chip" onClick={() => setPay(String(plan.balance))}>Full balance {money(plan.balance)}</button>
                <button type="button" className="chip" onClick={() => setPay('0')}>No payment today</button>
              </div>
            </div>
          ) : (
            <p className="small muted">This plan is fully paid{plan.payment_type === 'upfront' ? ' (paid upfront)' : ''}.</p>
          )}

          <Sum
            rows={[
              ['Remaining now', money(plan.balance)],
              ...(amount > 0 ? ([['Paying today', `− ${money(amount)}`, 'good']] as [ReactNode, ReactNode, 'good'][]) : []),
              ['Remaining after today', money(left), 'grand'],
            ]}
          />

          {after && (
            <Field label={`Follow-up: ${after.name}`} hint="next appointment">
              <input className="input" type="date" min={todayIST()} value={nextDue} onChange={(e) => setNextDue(e.target.value)} />
            </Field>
          )}
        </div>
      )}
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Display                                                             */
/* ------------------------------------------------------------------ */

export function SittingSteps({ sittings, highlight }: { sittings: PlanSitting[]; highlight?: string }) {
  return (
    <ol className="sit-steps">
      {sittings.map((s) => {
        const done = !!s.done_at || s.id === highlight
        return (
          <li key={s.id} className={done ? 'done' : ''}>
            <span className="sit-dot">{done ? <IconCheck /> : s.seq}</span>
            <span className="sit-text">
              <span className="sit-name">{s.name}</span>
              <span className="tiny faint">
                {money(s.price)}
                {s.done_at ? ` · done ${fmtDate(s.done_at.slice(0, 10))}` : s.id === highlight ? ' · today' : s.due_date ? ` · due ${fmtDate(s.due_date)}` : ''}
              </span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export function PlanCard({ plan, action, children }: { plan: Plan; action?: ReactNode; children?: ReactNode }) {
  const pct = plan.sittings_total ? (plan.sittings_done / plan.sittings_total) * 100 : 0
  const overdue = plan.next_due && plan.next_due < todayIST()
  return (
    <div className="plan-card">
      <div className="row between" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{plan.name}</div>
          <div className="tiny faint">
            {plan.payment_type === 'upfront' ? 'Paid upfront' : 'Installments'} · started {fmtDate(plan.created_at.slice(0, 10))}
          </div>
        </div>
        {plan.status === 'completed' ? (
          <span className="badge good">Completed</span>
        ) : plan.status === 'cancelled' ? (
          <span className="badge neutral">Cancelled</span>
        ) : Number(plan.balance) > 0 ? (
          <span className="badge warn">{money(plan.balance)} due</span>
        ) : (
          <span className="badge good">Paid</span>
        )}
      </div>
      <div className="plan-progress" aria-label={`${plan.sittings_done} of ${plan.sittings_total} sittings done`}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <dl className="plan-figs">
        <div><dt>Sittings</dt><dd>{plan.sittings_done} / {plan.sittings_total}</dd></div>
        <div><dt>Total</dt><dd>{money(plan.net)}{Number(plan.discount) > 0 && <span className="tiny faint" style={{ fontWeight: 400 }}> ({money(plan.discount)} off)</span>}</dd></div>
        <div><dt>Paid</dt><dd style={{ color: 'var(--good)' }}>{money(plan.paid)}</dd></div>
        <div><dt>Remaining</dt><dd style={{ color: Number(plan.balance) > 0 ? 'var(--warn)' : undefined }}>{money(plan.balance)}</dd></div>
      </dl>
      {plan.status === 'active' && plan.next_name && (
        <div className="small" style={{ display: 'flex', gap: 6, alignItems: 'center', color: overdue ? 'var(--bad)' : 'var(--ink-2)' }}>
          <IconClock width={15} height={15} />
          Next: <b>{plan.next_name}</b>
          {plan.next_due ? ` · ${overdue ? 'was due' : 'due'} ${fmtDate(plan.next_due)}` : ' · no date set'}
        </div>
      )}
      {children}
      {action}
    </div>
  )
}

/** Sittings and the payment history of one plan, with the balance left after each payment. */
export function PlanHistory({ plan }: { plan: Plan }) {
  const [sittings, setSittings] = useState<PlanSitting[] | null>(null)
  const [pays, setPays] = useState<PlanPayment[]>([])
  useEffect(() => {
    Promise.all([
      supabase.from('plan_sittings').select('*').eq('plan_id', plan.id).order('seq'),
      supabase.from('plan_payments').select('*, visits(slip_no, visit_date)').eq('plan_id', plan.id).order('created_at'),
    ]).then(([s, p]) => {
      setSittings((s.data as PlanSitting[]) ?? [])
      setPays((p.data as PlanPayment[]) ?? [])
    })
  }, [plan.id, plan.paid, plan.sittings_done])

  if (!sittings) return <Loading />
  let left = Number(plan.net)
  return (
    <div className="grid-2" style={{ gap: 14, marginTop: 4 }}>
      <div>
        <div className="sub-h">Sittings</div>
        <SittingSteps sittings={sittings} />
      </div>
      <div>
        <div className="sub-h">Payments</div>
        {pays.length === 0 ? (
          <p className="small muted">No payments yet.</p>
        ) : (
          <div className="mini-ledger">
            {pays.map((p) => {
              left -= Number(p.amount)
              return (
                <div key={p.id} className="mini-row">
                  <div>
                    <div className="small" style={{ fontWeight: 550 }}>{money(p.amount)} <span className="faint" style={{ fontWeight: 400 }}>· {p.mode}</span></div>
                    <div className="tiny faint">{fmtDate((p.visits?.visit_date ?? p.created_at).slice(0, 10))}{p.visits?.slip_no ? ` · ${p.visits.slip_no}` : ''}</div>
                  </div>
                  <div className="right">
                    <div className="tiny faint">left</div>
                    <div className="small num" style={{ fontWeight: 600 }}>{money(left)}</div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Patient ledger                                                      */
/* ------------------------------------------------------------------ */

interface LedgerRow {
  key: string
  ts: string
  date: string
  ref?: { to: string; label: string }
  what: string
  charge: number
  paid: number
}

export function PatientLedger({ visits, plans, payments }: { visits: Visit[]; plans: Plan[]; payments: (PlanPayment & { treatment_plans?: { name: string } | null })[] }) {
  const rows = useMemo(() => {
    const out: LedgerRow[] = []
    for (const v of visits) {
      const bill = Number(v.total) - Number(v.plan_total ?? 0)
      if (bill > 0 || Number(v.plan_total ?? 0) === 0) {
        out.push({
          key: 'v' + v.id,
          ts: v.created_at,
          date: v.visit_date,
          ref: { to: `/visits/${v.id}`, label: v.slip_no },
          what: v.payment_status === 'pending' ? 'Visit bill · payment pending' : `Visit bill · paid ${v.payment_mode}`,
          charge: bill,
          paid: v.payment_status === 'paid' ? bill : 0,
        })
      }
    }
    for (const p of plans) {
      if (p.status === 'cancelled') continue
      out.push({
        key: 'p' + p.id,
        ts: p.created_at,
        date: p.created_at.slice(0, 10),
        what: `${p.name} · ${p.sittings_total} sittings, ${p.payment_type === 'upfront' ? 'upfront' : 'installments'}${Number(p.discount) > 0 ? ` (${money(p.discount)} off)` : ''}`,
        charge: Number(p.net),
        paid: 0,
      })
    }
    for (const pay of payments) {
      const v = visits.find((x) => x.id === pay.visit_id)
      out.push({
        key: 'pp' + pay.id,
        ts: pay.created_at,
        date: v?.visit_date ?? pay.created_at.slice(0, 10),
        ref: v ? { to: `/visits/${v.id}`, label: v.slip_no } : undefined,
        what: `Payment · ${pay.treatment_plans?.name ?? 'treatment plan'} · ${pay.mode}`,
        charge: 0,
        paid: Number(pay.amount),
      })
    }
    out.sort((a, b) => a.ts.localeCompare(b.ts) || (a.charge > 0 ? -1 : 1))
    let bal = 0
    return out.map((r) => {
      bal += r.charge - r.paid
      return { ...r, balance: Math.round(bal * 100) / 100 }
    })
  }, [visits, plans, payments])

  const charged = rows.reduce((a, r) => a + r.charge, 0)
  const paid = rows.reduce((a, r) => a + r.paid, 0)
  const due = charged - paid

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Ledger</h2>
          <div className="sub">Every bill, plan and payment, with the balance after each one</div>
        </div>
        <span className={`badge ${due > 0 ? 'warn' : 'good'}`} style={{ fontSize: 13, padding: '4px 10px' }}>{due > 0 ? `${money(due)} due` : 'Nothing due'}</span>
      </div>
      <div className="ledger-sum">
        <div><span>Charged</span><b>{money(charged)}</b></div>
        <div><span>Paid</span><b style={{ color: 'var(--good)' }}>{money(paid)}</b></div>
        <div><span>Balance</span><b style={{ color: due > 0 ? 'var(--warn)' : undefined }}>{money(due)}</b></div>
      </div>
      {rows.length === 0 ? (
        <p className="muted small" style={{ padding: 20 }}>No bills yet.</p>
      ) : (
        <div className="table-wrap">
          <table className="t ledger">
            <thead>
              <tr>
                <th>Date</th>
                <th>Details</th>
                <th className="num hide-sm">Charged</th>
                <th className="num hide-sm">Paid</th>
                <th className="num">Balance</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.key}>
                  <td className="nowrap">
                    {fmtDate(r.date)}
                    {r.ref && <div className="tiny"><Link to={r.ref.to} className="slip" style={{ fontSize: 12 }}>{r.ref.label}</Link></div>}
                  </td>
                  <td>
                    {r.what}
                    <div className="show-sm tiny" style={{ marginTop: 2 }}>
                      {r.charge > 0 && <span className="muted">Charged {money(r.charge)}</span>}
                      {r.charge > 0 && r.paid > 0 && ' · '}
                      {r.paid > 0 && <span style={{ color: 'var(--good)', fontWeight: 600 }}>Paid {money(r.paid)}</span>}
                    </div>
                  </td>
                  <td className="num hide-sm">{r.charge ? money(r.charge) : ''}</td>
                  <td className="num hide-sm" style={{ color: 'var(--good)' }}>{r.paid ? money(r.paid) : ''}</td>
                  <td className="num" style={{ fontWeight: 600, color: r.balance > 0 ? 'var(--warn)' : undefined }}>{money(r.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
