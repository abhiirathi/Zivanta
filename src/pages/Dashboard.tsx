import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { HBars, SegmentBar, StackedColumns } from '../components/Charts'
import DateRange, { presetFor, type Range } from '../components/DateRange'
import InstallApp from '../components/InstallApp'
import { IconAlert, IconArrowDown, IconArrowUp, IconDownload } from '../components/icons'
import { DeptChip, ErrorNote, Loading } from '../components/ui'
import { downloadCSV, fmtDate, fmtDay, money, moneyCompact, pctChange, qty, todayIST } from '../lib/format'
import { errMsg, supabase } from '../lib/supabase'
import { deptName, type Dept, type Visit } from '../lib/types'

interface Stats {
  range: { from: string; to: string; days: number; prev_from: string; prev_to: string }
  summary: { visits: number; patients: number; new_patients: number; revenue: number; collected: number; pending: number; consultation: number; services: number; products: number; discount: number; avg_bill: number }
  previous: { visits: number; revenue: number }
  by_dept: { dept: Dept; name: string; visits: number; revenue: number; services: number; products: number }[]
  daily: { day: string; dental_visits: number; derma_visits: number; dental_revenue: number; derma_revenue: number }[]
  top_services: { name: string; dept: Dept; times: number; qty: number; revenue: number }[]
  top_products: { name: string; dept: Dept; times: number; qty: number; revenue: number }[]
  payment_modes: { mode: string; visits: number; amount: number }[]
  gender: { gender: string; patients: number }[]
  age_bands: { band: string; patients: number }[]
  inventory: { items: number; stock_value: number; retail_value: number; low_stock_count: number; low_stock: { id: string; name: string; dept: Dept | null; unit: string; stock_qty: number; reorder_level: number }[] }
  stock_used: { name: string; unit: string; qty: number }[]
}

const COLORS = { dental: '#257de0', derma: '#f47230' }

function Delta({ now, prev, label }: { now: number; prev: number; label: string }) {
  const d = pctChange(now, prev)
  if (d === null) return <span className="faint">no data for {label}</span>
  const up = d >= 0
  return (
    <>
      <span className={`delta ${up ? 'up' : 'down'}`}>
        {up ? <IconArrowUp width={12} height={12} /> : <IconArrowDown width={12} height={12} />}
        {Math.abs(d).toFixed(0)}%
      </span>
      <span>vs {label}</span>
    </>
  )
}

function groupWeekly(daily: Stats['daily']) {
  const out: Stats['daily'] = []
  for (let i = 0; i < daily.length; i += 7) {
    const chunk = daily.slice(i, i + 7)
    out.push({
      day: chunk[0].day,
      dental_visits: chunk.reduce((a, d) => a + d.dental_visits, 0),
      derma_visits: chunk.reduce((a, d) => a + d.derma_visits, 0),
      dental_revenue: chunk.reduce((a, d) => a + Number(d.dental_revenue), 0),
      derma_revenue: chunk.reduce((a, d) => a + Number(d.derma_revenue), 0),
    })
  }
  return out
}

export default function Dashboard() {
  const [range, setRange] = useState<Range>({ from: todayIST(), to: todayIST() })
  const [dept, setDept] = useState<Dept | 'all'>('all')
  const [stats, setStats] = useState<Stats | null>(null)
  const [recent, setRecent] = useState<Visit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [metric, setMetric] = useState<'revenue' | 'visits'>('revenue')
  const [showTable, setShowTable] = useState(false)

  useEffect(() => {
    setLoading(true)
    setError('')
    const d = dept === 'all' ? null : dept
    let rq = supabase
      .from('visits')
      .select('*, patients(name, age, gender, phone)')
      .gte('visit_date', range.from)
      .lte('visit_date', range.to)
      .order('created_at', { ascending: false })
      .limit(8)
    if (d) rq = rq.eq('dept', d)
    Promise.all([supabase.rpc('dashboard_stats', { p_from: range.from, p_to: range.to, p_dept: d }), rq]).then(([s, r]) => {
      if (s.error) setError(errMsg(s.error))
      else setStats(s.data as Stats)
      setRecent((r.data as Visit[]) ?? [])
      setLoading(false)
    })
  }, [range, dept])

  const preset = presetFor(range)
  const prevLabel = preset === 'today' ? 'yesterday' : preset === 'yesterday' ? 'day before' : 'previous period'
  const weekly = (stats?.daily.length ?? 0) > 62
  const series = useMemo(() => {
    const all = [
      { key: 'dental', label: 'Dental', color: COLORS.dental },
      { key: 'derma', label: 'Derma & Hair', color: COLORS.derma },
    ]
    return dept === 'all' ? all : all.filter((s) => s.key === dept)
  }, [dept])
  const chartData = useMemo(() => {
    if (!stats) return []
    const rows = weekly ? groupWeekly(stats.daily) : stats.daily
    return rows.map((d) => ({
      x: d.day,
      values: metric === 'revenue' ? { dental: Number(d.dental_revenue), derma: Number(d.derma_revenue) } : { dental: d.dental_visits, derma: d.derma_visits },
    }))
  }, [stats, metric, weekly])

  function exportDaily() {
    if (!stats) return
    downloadCSV(`zivanta-daily-${range.from}-to-${range.to}.csv`, [
      ['Date', 'Dental visits', 'Derma visits', 'Dental revenue', 'Derma revenue', 'Total revenue'],
      ...stats.daily.map((d) => [d.day, d.dental_visits, d.derma_visits, d.dental_revenue, d.derma_revenue, Number(d.dental_revenue) + Number(d.derma_revenue)]),
    ])
  }

  const s = stats?.summary
  const single = range.from === range.to

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="sub">{single ? fmtDate(range.from) : `${fmtDate(range.from)} – ${fmtDate(range.to)}`}{dept !== 'all' ? ` · ${deptName(dept)}` : ''}</p>
        </div>
        <div className="head-actions">
          <InstallApp className="btn hide-sm" />
          <button className="btn" onClick={exportDaily} disabled={!stats}><IconDownload /> Export</button>
        </div>
      </div>

      <div className="card card-pad stack" style={{ marginBottom: 16 }}>
        <DateRange value={range} onChange={setRange} presets={['today', 'yesterday', '7d', '30d', 'month', 'lastmonth']} />
        <div className="seg" role="group" aria-label="Department">
          {(['all', 'dental', 'derma'] as const).map((d) => (
            <button key={d} className={dept === d ? 'on' : ''} onClick={() => setDept(d)}>
              {d !== 'all' && <span className={`dot ${d}`} style={{ width: 8, height: 8, borderRadius: 9, display: 'inline-block' }} />}
              {d === 'all' ? 'Both departments' : deptName(d)}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {!stats ? (
        loading ? <Loading /> : null
      ) : (
        <div className="stack" style={{ opacity: loading ? 0.55 : 1, transition: 'opacity 0.15s' }}>
          {/* Headline */}
          <div className="grid-2">
            <div className="card card-pad">
              <div className="tile-label">Revenue billed</div>
              <div className="hero-value" style={{ marginTop: 8 }}>{money(s!.revenue)}</div>
              <div className="tile-foot" style={{ marginTop: 10 }}>
                <Delta now={Number(s!.revenue)} prev={Number(stats.previous.revenue)} label={prevLabel} />
              </div>
              <div className="divider" style={{ margin: '16px 0' }} />
              <div className="grid-3 keep" style={{ gap: 10 }}>
                <div>
                  <div className="tiny muted">Consultation</div>
                  <div style={{ fontWeight: 600 }}>{money(s!.consultation)}</div>
                </div>
                <div>
                  <div className="tiny muted">Treatments</div>
                  <div style={{ fontWeight: 600 }}>{money(s!.services)}</div>
                </div>
                <div>
                  <div className="tiny muted">Products</div>
                  <div style={{ fontWeight: 600 }}>{money(s!.products)}</div>
                </div>
              </div>
            </div>
            <div className="grid-2 keep" style={{ gap: 16 }}>
              <div className="card tile">
                <div className="tile-label">Patients seen</div>
                <div className="tile-value">{s!.visits}</div>
                <div className="tile-foot"><Delta now={s!.visits} prev={stats.previous.visits} label={prevLabel} /></div>
              </div>
              <div className="card tile">
                <div className="tile-label">New patients</div>
                <div className="tile-value">{s!.new_patients}</div>
                <div className="tile-foot">{s!.visits - s!.new_patients >= 0 ? `${Math.max(s!.visits - s!.new_patients, 0)} returning visits` : ''}</div>
              </div>
              <div className="card tile">
                <div className="tile-label">Average bill</div>
                <div className="tile-value">{money(s!.avg_bill)}</div>
                <div className="tile-foot">{Number(s!.discount) > 0 ? `${money(s!.discount)} discounts given` : 'no discounts'}</div>
              </div>
              <div className="card tile">
                <div className="tile-label">Pending payments</div>
                <div className="tile-value" style={{ color: Number(s!.pending) > 0 ? 'var(--warn)' : undefined }}>{money(s!.pending)}</div>
                <div className="tile-foot">{money(s!.collected)} collected</div>
              </div>
            </div>
          </div>

          {/* Department split */}
          {dept === 'all' && (
            <div className="card card-pad stack">
              <div className="row between">
                <h2>By department</h2>
                <span className="small muted">Share of revenue</span>
              </div>
              <SegmentBar
                parts={stats.by_dept.map((d) => ({ key: d.dept, label: d.name, value: Number(d.revenue), color: COLORS[d.dept], ink: d.dept === 'derma' ? '#1d140e' : '#fff' }))}
              />
              <div className="grid-2">
                {stats.by_dept.map((d) => (
                  <div key={d.dept} className="row between" style={{ padding: '12px 14px', background: 'var(--surface-2)', borderRadius: 'var(--radius)', border: '1px solid var(--line)' }}>
                    <div>
                      <DeptChip dept={d.dept} />
                      <div className="small muted" style={{ marginTop: 6 }}>{d.visits} patient{d.visits === 1 ? '' : 's'} · treatments {money(d.services)} · products {money(d.products)}</div>
                    </div>
                    <div style={{ fontWeight: 650, fontSize: 20 }}>{money(d.revenue)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Trend */}
          {!single && (
            <div className="card">
              <div className="card-head">
                <div>
                  <h2>{metric === 'revenue' ? 'Revenue' : 'Patients'} {weekly ? 'per week' : 'per day'}</h2>
                  <div className="legend" style={{ marginTop: 6 }}>
                    {series.map((x) => <span key={x.key}><i style={{ background: x.color }} />{x.label}</span>)}
                  </div>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <div className="seg">
                    <button className={metric === 'revenue' ? 'on' : ''} onClick={() => setMetric('revenue')}>Revenue</button>
                    <button className={metric === 'visits' ? 'on' : ''} onClick={() => setMetric('visits')}>Patients</button>
                  </div>
                  <button className="btn btn-sm btn-ghost" onClick={() => setShowTable(!showTable)}>{showTable ? 'Chart' : 'Table'}</button>
                </div>
              </div>
              <div style={{ padding: '16px 16px 8px' }}>
                {showTable ? (
                  <div className="table-wrap" style={{ maxHeight: 320, overflow: 'auto' }}>
                    <table className="t">
                      <thead><tr><th>{weekly ? 'Week of' : 'Date'}</th>{series.map((x) => <th key={x.key} className="num">{x.label}</th>)}<th className="num">Total</th></tr></thead>
                      <tbody>
                        {chartData.map((d) => (
                          <tr key={d.x}>
                            <td>{fmtDay(d.x)}</td>
                            {series.map((x) => <td key={x.key} className="num">{metric === 'revenue' ? money(d.values[x.key as Dept]) : d.values[x.key as Dept]}</td>)}
                            <td className="num" style={{ fontWeight: 600 }}>{metric === 'revenue' ? money(series.reduce((a, x) => a + d.values[x.key as Dept], 0)) : series.reduce((a, x) => a + d.values[x.key as Dept], 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <StackedColumns
                    data={chartData.map((d) => ({ x: d.x, values: d.values }))}
                    series={series}
                    xLabel={(x) => (weekly ? `w/c ${fmtDay(x)}` : fmtDay(x))}
                    yFormat={metric === 'revenue' ? moneyCompact : (v) => String(Math.round(v * 10) / 10)}
                    tipFormat={metric === 'revenue' ? money : (v) => `${v} patient${v === 1 ? '' : 's'}`}
                  />
                )}
              </div>
            </div>
          )}

          {/* Services and products */}
          <div className="grid-2">
            <div className="card card-pad">
              <h2 style={{ marginBottom: 8 }}>Top treatments</h2>
              <HBars
                rows={stats.top_services.map((t) => ({ key: t.dept + t.name, label: t.name, sub: `${qty(t.qty)} done · ${deptName(t.dept)}`, value: Number(t.revenue), color: COLORS[t.dept] }))}
                format={money}
                empty="No treatments billed in this period."
              />
            </div>
            <div className="card card-pad">
              <h2 style={{ marginBottom: 8 }}>Top products sold</h2>
              <HBars
                rows={stats.top_products.map((t) => ({ key: t.dept + t.name, label: t.name, sub: `${qty(t.qty)} sold`, value: Number(t.revenue), color: COLORS[t.dept] }))}
                format={money}
                empty="No products sold in this period."
              />
            </div>
          </div>

          {/* Inventory */}
          <div className="grid-2">
            <div className="card">
              <div className="card-head">
                <div>
                  <h2>Inventory</h2>
                  <div className="sub">{stats.inventory.items} items · {money(stats.inventory.stock_value)} at cost · {money(stats.inventory.retail_value)} at sale price</div>
                </div>
                <Link to="/inventory" className="btn btn-sm">Open</Link>
              </div>
              {stats.inventory.low_stock.length === 0 ? (
                <p className="muted small" style={{ padding: 20 }}>Everything is above its reorder level.</p>
              ) : (
                <div className="list">
                  {stats.inventory.low_stock.map((i) => (
                    <div key={i.id} className="list-row" style={{ minHeight: 52 }}>
                      <div className="grow">
                        <div className="title small">{i.name}</div>
                        <div className="tiny faint">{deptName(i.dept)} · reorder at {qty(i.reorder_level)}</div>
                      </div>
                      <span className={`badge ${Number(i.stock_qty) <= 0 ? 'bad' : 'warn'}`}>
                        <IconAlert /> {qty(i.stock_qty)} {i.unit} left
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="card card-pad">
              <h2 style={{ marginBottom: 8 }}>Stock used and sold</h2>
              <HBars rows={stats.stock_used.map((u) => ({ key: u.name, label: u.name, value: Number(u.qty) }))} format={(v) => qty(v)} color="var(--ink-3)" empty="No stock went out in this period." />
            </div>
          </div>

          {/* Patients */}
          <div className="grid-3">
            <div className="card card-pad">
              <h2 style={{ marginBottom: 8 }}>Payment modes</h2>
              <HBars rows={stats.payment_modes.map((p) => ({ key: p.mode, label: p.mode, sub: `${p.visits} bill${p.visits === 1 ? '' : 's'}`, value: Number(p.amount) }))} format={money} />
            </div>
            <div className="card card-pad">
              <h2 style={{ marginBottom: 8 }}>Patients by gender</h2>
              <HBars rows={stats.gender.map((g) => ({ key: g.gender, label: g.gender, value: g.patients }))} format={(v) => String(v)} />
            </div>
            <div className="card card-pad">
              <h2 style={{ marginBottom: 8 }}>Patients by age</h2>
              <HBars rows={stats.age_bands.map((g) => ({ key: g.band, label: g.band, value: g.patients }))} format={(v) => String(v)} />
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <h2>Latest patients</h2>
                <div className="sub">Most recent visits in this period</div>
              </div>
              <Link to="/visits" className="btn btn-sm">All visits</Link>
            </div>
            {recent.length === 0 ? (
              <p className="muted small" style={{ padding: 20 }}>No visits in this period.</p>
            ) : (
              <div className="list">
                {recent.map((v) => (
                  <Link key={v.id} to={`/visits/${v.id}`} className="list-row">
                    <div className="grow">
                      <div className="row" style={{ gap: 8 }}>
                        <span className="slip">{v.slip_no}</span>
                        {v.payment_status === 'pending' && <span className="badge warn">Pending</span>}
                      </div>
                      <div className="title small" style={{ marginTop: 2 }}>
                        {v.patients?.name} <span className="faint" style={{ fontWeight: 400 }}>· {[v.patients?.age != null ? `${v.patients.age}y` : null, v.patients?.gender, v.patients?.phone].filter(Boolean).join(', ')}</span>
                      </div>
                    </div>
                    <div className="right">
                      <div className="num" style={{ fontWeight: 600 }}>{money(v.total)}</div>
                      <div className="tiny faint">{single ? '' : fmtDay(v.visit_date)}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
          <p className="tiny faint" style={{ textAlign: 'center' }}>Compared with {fmtDate(stats.range.prev_from)}{stats.range.prev_from !== stats.range.prev_to ? ` – ${fmtDate(stats.range.prev_to)}` : ''} · updated {new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</p>
        </div>
      )}
    </>
  )
}
