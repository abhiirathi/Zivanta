import { createClient } from '@supabase/supabase-js'

// Public values: the project URL and the publishable key are meant to ship in the browser bundle.
// Access is enforced by Row Level Security in the database. Env vars override these if set.
const DEFAULT_URL = 'https://mlpabdwevohjbmuoxvvi.supabase.co'
const DEFAULT_KEY = 'sb_publishable_2wbw9LyOdvjFOm0AvXf-KQ_oM3FQTcn'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || DEFAULT_URL
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || DEFAULT_KEY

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
