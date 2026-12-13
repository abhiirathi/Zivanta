export type Dept = 'dental' | 'derma'
export type Role = 'owner' | 'staff'

export const DEPTS: { code: Dept; name: string; short: string }[] = [
  { code: 'dental', name: 'Dental', short: 'Dental' },
  { code: 'derma', name: 'Derma', short: 'Derma' },
]

export const deptName = (d: Dept | null | undefined) =>
  d ? (DEPTS.find((x) => x.code === d)?.name ?? d) : 'Shared'

export interface Profile {
  id: string
  email: string | null
  full_name: string | null
  role: Role | null
}

export interface Department {
  code: Dept
  name: string
  prefix: string
  consultation_fee: number
  last_seq: number
}

export interface Patient {
  id: string
  name: string
  age: number | null
  gender: 'Male' | 'Female' | 'Other' | null
  phone: string | null
  address: string | null
  allergies: string | null
  medical_history: string | null
  created_at: string
}

export type PaymentMode = 'Cash' | 'UPI' | 'Card' | 'Other'
export const PAYMENT_MODES: PaymentMode[] = ['Cash', 'UPI', 'Card', 'Other']

export interface Visit {
  id: string
  slip_no: string
  seq: number
  dept: Dept
  patient_id: string
  visit_date: string
  created_at: string
  doctor_name: string | null
  chief_complaint: string | null
  consultation_fee: number
  services_total: number
  products_total: number
  discount: number
  total: number
  payment_mode: PaymentMode
  payment_status: 'paid' | 'pending'
  notes: string | null
  follow_up_date: string | null
  plan_total: number
  patients?: Patient
}

export interface VisitItem {
  id: string
  visit_id: string
  kind: 'service' | 'product'
  service_id: string | null
  item_id: string | null
  name: string
  rate: number
  qty: number
  discount: number
  amount: number
  created_at: string
}

export interface Stage {
  name: string
  price: number
}

export interface Service {
  id: string
  dept: Dept
  name: string
  category: string | null
  rate: number
  active: boolean
  /** How many sittings (visits) the treatment takes. 1 = single visit. */
  sittings: number
  /** Price of each sitting; their sum is the rate. Empty for single-visit services. */
  stages: Stage[]
}

export interface InventoryItem {
  id: string
  dept: Dept | null
  brand: string | null
  name: string
  category: string | null
  unit: string
  sku: string | null
  cost_price: number
  sale_price: number
  stock_qty: number
  reorder_level: number
  active: boolean
}

export type MovementKind = 'opening' | 'purchase' | 'sale' | 'sale_return' | 'used' | 'adjust'

export const MOVEMENT_LABEL: Record<MovementKind, string> = {
  opening: 'Opening stock',
  purchase: 'Stock in',
  sale: 'Sold',
  sale_return: 'Returned',
  used: 'Used in clinic',
  adjust: 'Adjustment',
}

export interface StockMovement {
  id: string
  item_id: string
  kind: MovementKind
  qty: number
  unit_cost: number | null
  note: string | null
  visit_id: string | null
  created_at: string
  inventory_items?: { name: string; unit: string }
  visits?: { slip_no: string } | null
}

export interface Doctor {
  id: string
  name: string
  dept: Dept
  active: boolean
}

export interface ClinicSettings {
  clinic_name: string
  tagline: string | null
  address: string | null
  phone: string | null
  email: string | null
  gstin: string | null
  receipt_footer: string | null
}

/** "Brand Product" for bills and lists. */
export const itemLabel = (i: { brand?: string | null; name: string }) => (i.brand ? `${i.brand} ${i.name}` : i.name)

export type PaymentType = 'upfront' | 'installments'

/** Row of the plan_overview view: a treatment plan with what is paid, what is left and the next sitting. */
export interface Plan {
  id: string
  patient_id: string
  dept: Dept
  service_id: string | null
  name: string
  total: number
  discount: number
  net: number
  payment_type: PaymentType
  status: 'active' | 'completed' | 'cancelled'
  started_visit_id: string | null
  notes: string | null
  created_at: string
  paid: number
  balance: number
  sittings_total: number
  sittings_done: number
  next_seq: number | null
  next_name: string | null
  next_due: string | null
}

export interface PlanSitting {
  id: string
  plan_id: string
  seq: number
  name: string
  price: number
  due_date: string | null
  done_visit_id: string | null
  done_at: string | null
}

export interface PlanPayment {
  id: string
  plan_id: string
  visit_id: string | null
  amount: number
  mode: PaymentMode
  created_at: string
  visits?: { slip_no: string; visit_date: string } | null
}

export interface FollowUp {
  kind: 'plan' | 'visit'
  ref_id: string
  due_date: string
  patient_id: string
  dept: Dept
  title: string
  seq: number | null
  sittings_total: number | null
  balance: number | null
  patient_name: string
  patient_phone: string | null
}

/** Split a total into n sittings, rounding to whole rupees and putting the remainder on the first sitting. */
export function splitStages(total: number, n: number, names?: string[]): Stage[] {
  const count = Math.max(1, Math.floor(n))
  const each = Math.floor(total / count)
  return Array.from({ length: count }, (_, i) => ({
    name: names?.[i] || `Sitting ${i + 1}`,
    price: i === 0 ? total - each * (count - 1) : each,
  }))
}
