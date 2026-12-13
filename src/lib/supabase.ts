import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && key)

export const supabase = createClient(url ?? 'http://localhost:54321', key ?? 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

export function errMsg(e: unknown): string {
  if (!e) return 'Something went wrong'
  if (typeof e === 'string') return e
  const m = (e as { message?: string }).message ?? String(e)
  if (m.includes('duplicate key') && m.includes('services')) return 'A service with this name already exists in this department.'
  if (m.includes('duplicate key') && m.includes('inventory')) return 'An item with this name already exists.'
  if (m.includes('duplicate key') && m.includes('invites')) return 'This email has already been added.'
  if (m.includes('row-level security') || m.includes('permission denied')) return 'You do not have permission to do this.'
  return m
}
