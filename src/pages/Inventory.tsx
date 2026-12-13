import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconAlert, IconArrowDown, IconArrowUp, IconBox, IconDownload, IconEdit, IconPlus, IconSearch } from '../components/icons'
import { Empty, ErrorNote, Field, Loading, Modal, useToast } from '../components/ui'
import { useAuth } from '../lib/auth'
import { downloadCSV, fmtDateTime, money, qty } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import { DEPTS, MOVEMENT_LABEL, deptName, type Dept, type InventoryItem, type StockMovement } from '../lib/types'

type Filter = 'all' | Dept | 'shared'
type MoveKind = 'purchase' | 'used' | 'adjust'

export default function Inventory() {
  const { isOwner } = useAuth()
  const [tab, setTab] = useState<'items' | 'ledger'>('items')
  const [items, setItems] = useState<InventoryItem[] | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [lowOnly, setLowOnly] = useState(false)
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<InventoryItem | 'new' | null>(null)
  const [moving, setMoving] = useState<{ item: InventoryItem; kind: MoveKind } | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('inventory_items').select('*').order('name')
    if (error) setError(errMsg(error))
    setItems((data as InventoryItem[]) ?? [])
  }, [])
  useEffect(() => { load() }, [load])

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (items ?? []).filter((i) =>
      i.active &&
      (filter === 'all' || (filter === 'shared' ? i.dept === null : i.dept === filter)) &&
      (!lowOnly || Number(i.stock_qty) <= Number(i.reorder_level)) &&
      (!s || i.name.toLowerCase().includes(s) || (i.category ?? '').toLowerCase().includes(s) || (i.sku ?? '').toLowerCase().includes(s)),
    )
  }, [items, filter, lowOnly, q])

  const active = (items ?? []).filter((i) => i.active)
  const low = active.filter((i) => Number(i.stock_qty) <= Number(i.reorder_level))
  const value = active.reduce((a, i) => a + Math.max(Number(i.stock_qty), 0) * Number(i.cost_price), 0)

  function exportCSV() {
    downloadCSV('zivanta-inventory.csv', [
      ['Item', 'Department', 'Category', 'SKU', 'Unit', 'In stock', 'Reorder at', 'Cost price', 'Sale price', 'Stock value (cost)'],
      ...active.map((i) => [i.name, deptName(i.dept), i.category, i.sku, i.unit, i.stock_qty, i.reorder_level, i.cost_price, i.sale_price, Math.max(Number(i.stock_qty), 0) * Number(i.cost_price)]),
    ])
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Inventory</h1>
          <p className="sub">Creams, medicines, caps and consumables for both departments. Sales on bills reduce stock automatically.</p>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={exportCSV} disabled={!active.length}><IconDownload /> Export</button>
          {isOwner && <button className="btn btn-primary" onClick={() => setEditing('new')}><IconPlus /> Add item</button>}
        </div>
      </div>

      <div className="grid-3" style={{ marginBottom: 16 }}>
        <div className="card tile">
          <div className="tile-label">Items in stock list</div>
          <div className="tile-value">{active.length}</div>
        </div>
        <button className="card tile" style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit' }} onClick={() => { setLowOnly(true); setTab('items') }}>
          <div className="tile-label">Low or out of stock</div>
          <div className="tile-value" style={{ color: low.length ? 'var(--bad)' : undefined }}>{low.length}</div>
          <div className="tile-foot">{low.length ? <span className="badge bad"><IconAlert /> Reorder needed</span> : 'All above reorder level'}</div>
        </button>
        {isOwner && (
          <div className="card tile">
            <div className="tile-label">Stock value at cost</div>
            <div className="tile-value">{money(value)}</div>
          </div>
        )}
      </div>

      <div className="seg" style={{ marginBottom: 14 }}>
        <button className={tab === 'items' ? 'on' : ''} onClick={() => setTab('items')}>Items</button>
        <button className={tab === 'ledger' ? 'on' : ''} onClick={() => setTab('ledger')}>Stock history</button>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      {tab === 'ledger' ? (
        <Ledger />
      ) : (
        <>
          <div className="filters" style={{ marginBottom: 14 }}>
            <div className="seg" role="group" aria-label="Department">
              {(['all', 'dental', 'derma', 'shared'] as const).map((f) => (
                <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
                  {f === 'all' ? 'All' : f === 'shared' ? 'Shared' : deptName(f)}
                </button>
              ))}
            </div>
            <div style={{ position: 'relative', flex: '1 1 200px' }}>
              <IconSearch style={{ position: 'absolute', left: 11, top: 9, color: 'var(--ink-3)' }} />
              <input className="input input-sm" style={{ paddingLeft: 36 }} placeholder="Search items" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <label className="row small muted" style={{ gap: 6, minHeight: 36 }}>
              <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Low stock only
            </label>
          </div>

          <div className="card">
            {!items ? <Loading /> : list.length === 0 ? (
              <Empty icon={<IconBox />} title={items.length ? 'No items match' : 'No inventory yet'}>
                {items.length ? 'Clear the filters to see everything.' : isOwner ? 'Add creams, medicines, caps and other stock with their opening quantity.' : 'Ask the owner to add the stock list.'}
              </Empty>
            ) : (
              <div className="table-wrap">
                <table className="t">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th className="num">In stock</th>
                      <th className="num hide-sm">Sale price</th>
                      {isOwner && <th className="num hide-sm">Cost</th>}
                      <th className="right">Update stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((i) => {
                      const isLow = Number(i.stock_qty) <= Number(i.reorder_level)
                      return (
                        <tr key={i.id}>
                          <td>
                            <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                              {i.dept ? <span className={`dot ${i.dept}`} style={{ width: 8, height: 8, borderRadius: 9, flex: 'none' }} title={deptName(i.dept)} /> : <span className="dot" style={{ width: 8, height: 8, borderRadius: 9, background: 'var(--line-strong)', flex: 'none' }} title="Shared" />}
                              <div>
                                <div className="primary">{i.name}</div>
                                <div className="tiny faint">{[i.category, i.sku].filter(Boolean).join(' · ') || deptName(i.dept)}</div>
                              </div>
                            </div>
                          </td>
                          <td className="num">
                            <div style={{ fontWeight: 600, color: isLow ? 'var(--bad)' : undefined }}>{qty(i.stock_qty)} <span className="faint small" style={{ fontWeight: 400 }}>{i.unit}</span></div>
                            {isLow && <span className="badge bad" style={{ marginTop: 2 }}><IconAlert /> {Number(i.stock_qty) <= 0 ? 'Out' : 'Low'}</span>}
                          </td>
                          <td className="num hide-sm">{Number(i.sale_price) ? money(i.sale_price) : '—'}</td>
                          {isOwner && <td className="num hide-sm muted">{money(i.cost_price)}</td>}
                          <td className="right">
                            <div className="row" style={{ gap: 4, justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                              <button className="btn btn-sm" onClick={() => setMoving({ item: i, kind: 'purchase' })} title="Stock in"><IconArrowUp /><span className="hide-sm">In</span></button>
                              <button className="btn btn-sm" onClick={() => setMoving({ item: i, kind: 'used' })} title="Used in clinic"><IconArrowDown /><span className="hide-sm">Used</span></button>
                              {isOwner && <button className="btn btn-ghost icon-btn" onClick={() => setEditing(i)} aria-label={`Edit ${i.name}`}><IconEdit /></button>}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {editing && <ItemModal item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} onAdjust={(it) => { setEditing(null); setMoving({ item: it, kind: 'adjust' }) }} />}
      {moving && <MoveModal {...moving} onClose={() => setMoving(null)} onSaved={() => { setMoving(null); load() }} />}
    </>
  )
}

function MoveModal({ item, kind, onClose, onSaved }: { item: InventoryItem; kind: MoveKind; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [amount, setAmount] = useState('')
  const [cost, setCost] = useState(item.cost_price?.toString() ?? '')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const title = kind === 'purchase' ? 'Stock in' : kind === 'used' ? 'Used in clinic' : 'Correct stock count'
  const n = Number(amount)
  const delta = kind === 'purchase' ? n : kind === 'used' ? -n : n - Number(item.stock_qty)
  const after = Number(item.stock_qty) + (Number.isFinite(delta) ? delta : 0)

  async function save() {
    if (amount === '' || !Number.isFinite(n) || n < 0 || (kind !== 'adjust' && n === 0)) return toast('Enter a valid quantity', true)
    if (kind === 'adjust' && delta === 0) return toast('Count is the same as the current stock', true)
    setBusy(true)
    const { error } = await supabase.from('stock_movements').insert({
      item_id: item.id,
      kind,
      qty: delta,
      unit_cost: kind === 'purchase' && cost !== '' ? Number(cost) : null,
      note: note.trim() || (kind === 'adjust' ? `Count corrected to ${n}` : null),
    })
    setBusy(false)
    if (error) return toast(errMsg(error), true)
    toast(`${item.name}: ${qty(after)} ${item.unit} now`)
    onSaved()
  }

  return (
    <Modal title={`${title} · ${item.name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <div className="stack">
        <div className="picked">
          <div style={{ flex: 1 }}>
            <div className="small muted">Current stock</div>
            <div style={{ fontWeight: 650, fontSize: 20 }}>{qty(item.stock_qty)} {item.unit}</div>
          </div>
          {amount !== '' && (
            <div className="right">
              <div className="small muted">After this</div>
              <div style={{ fontWeight: 650, fontSize: 20, color: after < 0 ? 'var(--bad)' : undefined }}>{qty(after)} {item.unit}</div>
            </div>
          )}
        </div>
        <div className="form-grid">
          <Field label={kind === 'adjust' ? `Actual count on shelf (${item.unit})` : `Quantity (${item.unit})`} className={kind === 'purchase' ? 'col-3' : 'col-6'}>
            <input className="input num" type="number" min={0} step="any" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          </Field>
          {kind === 'purchase' && (
            <Field label="Cost per unit (₹)" hint="optional" className="col-3">
              <input className="input num" type="number" min={0} step="any" value={cost} onChange={(e) => setCost(e.target.value)} />
            </Field>
          )}
          <Field label="Note" hint={kind === 'purchase' ? 'supplier, bill no.' : kind === 'used' ? 'procedure or reason' : 'reason'} className="col-6">
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  )
}

function ItemModal({ item, onClose, onSaved, onAdjust }: { item: InventoryItem | null; onClose: () => void; onSaved: () => void; onAdjust: (i: InventoryItem) => void }) {
  const toast = useToast()
  const [f, setF] = useState({
    dept: (item ? item.dept ?? 'shared' : 'derma') as Dept | 'shared',
    name: item?.name ?? '', category: item?.category ?? '', unit: item?.unit ?? 'pcs', sku: item?.sku ?? '',
    cost_price: item?.cost_price?.toString() ?? '', sale_price: item?.sale_price?.toString() ?? '',
    reorder_level: item?.reorder_level?.toString() ?? '5', opening: '',
  })
  const [busy, setBusy] = useState(false)

  async function save() {
    if (!f.name.trim()) return toast('Item name is required', true)
    setBusy(true)
    const payload = {
      dept: f.dept === 'shared' ? null : f.dept,
      name: f.name.trim(), category: f.category.trim() || null, unit: f.unit.trim() || 'pcs', sku: f.sku.trim() || null,
      cost_price: Number(f.cost_price) || 0, sale_price: Number(f.sale_price) || 0, reorder_level: Number(f.reorder_level) || 0,
    }
    try {
      if (item) {
        const { error } = await supabase.from('inventory_items').update(payload).eq('id', item.id)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('inventory_items').insert(payload).select('id').single()
        if (error) throw error
        if (Number(f.opening) > 0) {
          const { error: e2 } = await supabase.from('stock_movements').insert({ item_id: data.id, kind: 'opening', qty: Number(f.opening), unit_cost: payload.cost_price })
          if (e2) throw e2
        }
      }
      toast(item ? 'Item updated' : 'Item added')
      onSaved()
    } catch (e) {
      toast(errMsg(e), true)
      setBusy(false)
    }
  }

  async function archive() {
    if (!item) return
    if (!window.confirm(`Remove ${item.name} from the stock list? Its history stays.`)) return
    const { error } = await supabase.from('inventory_items').update({ active: false }).eq('id', item.id)
    if (error) return toast(errMsg(error), true)
    toast('Item removed')
    onSaved()
  }

  return (
    <Modal
      title={item ? 'Edit item' : 'Add inventory item'}
      onClose={onClose}
      wide
      footer={
        <>
          {item && <button className="btn btn-danger" style={{ marginRight: 'auto' }} onClick={archive}>Remove</button>}
          {item && <button className="btn" onClick={() => onAdjust(item)}>Correct count</button>}
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </>
      }
    >
      <div className="form-grid">
        <div className="field col-6">
          <span>Used by</span>
          <div className="seg">
            {DEPTS.map((d) => <button type="button" key={d.code} className={f.dept === d.code ? 'on' : ''} onClick={() => setF({ ...f, dept: d.code })}>{d.name}</button>)}
            <button type="button" className={f.dept === 'shared' ? 'on' : ''} onClick={() => setF({ ...f, dept: 'shared' })}>Both</button>
          </div>
        </div>
        <Field label="Item name" className="col-4"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Sunscreen SPF 50, Zirconia cap" autoFocus /></Field>
        <Field label="Unit" className="col-2"><input className="input" list="units" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /><datalist id="units">{['pcs', 'tube', 'bottle', 'box', 'strip', 'vial', 'ml', 'g', 'pack'].map((u) => <option key={u} value={u} />)}</datalist></Field>
        <Field label="Category" hint="optional" className="col-3"><input className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="e.g. Creams, Consumables" /></Field>
        <Field label="SKU / batch" hint="optional" className="col-3"><input className="input" value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} /></Field>
        <Field label="Cost price (₹)" className="col-2"><input className="input num" type="number" min={0} step="any" value={f.cost_price} onChange={(e) => setF({ ...f, cost_price: e.target.value })} /></Field>
        <Field label="Sale price (₹)" hint="0 if not sold" className="col-2"><input className="input num" type="number" min={0} step="any" value={f.sale_price} onChange={(e) => setF({ ...f, sale_price: e.target.value })} /></Field>
        <Field label="Reorder at" className="col-2"><input className="input num" type="number" min={0} step="any" value={f.reorder_level} onChange={(e) => setF({ ...f, reorder_level: e.target.value })} /></Field>
        {!item && <Field label={`Opening stock (${f.unit || 'pcs'})`} className="col-6"><input className="input num" type="number" min={0} step="any" value={f.opening} onChange={(e) => setF({ ...f, opening: e.target.value })} placeholder="How many are on the shelf now" /></Field>}
      </div>
    </Modal>
  )
}

function Ledger() {
  const [rows, setRows] = useState<StockMovement[] | null>(null)
  useEffect(() => {
    supabase
      .from('stock_movements')
      .select('*, inventory_items(name, unit), visits(slip_no)')
      .order('created_at', { ascending: false })
      .limit(300)
      .then(({ data }) => setRows((data as StockMovement[]) ?? []))
  }, [])
  return (
    <div className="card">
      {!rows ? <Loading /> : rows.length === 0 ? <Empty icon={<IconBox />} title="No stock changes yet" /> : (
        <div className="table-wrap">
          <table className="t">
            <thead>
              <tr><th>When</th><th>Item</th><th>Type</th><th className="num">Change</th><th className="hide-sm">Note</th></tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id}>
                  <td className="nowrap small muted">{fmtDateTime(m.created_at)}</td>
                  <td className="primary">{m.inventory_items?.name}</td>
                  <td><span className={`badge ${Number(m.qty) > 0 ? 'good' : 'neutral'}`}>{MOVEMENT_LABEL[m.kind]}</span></td>
                  <td className="num" style={{ fontWeight: 600 }}>{Number(m.qty) > 0 ? '+' : ''}{qty(m.qty)} <span className="faint small" style={{ fontWeight: 400 }}>{m.inventory_items?.unit}</span></td>
                  <td className="hide-sm small muted">
                    {m.visits?.slip_no ? <Link to={`/visits/${m.visit_id}`} className="slip">{m.visits.slip_no}</Link> : m.note || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
