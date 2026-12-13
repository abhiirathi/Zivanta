import { createClient } from '@supabase/supabase-js'

// Public values: the project URL and the publishable key are meant to ship in the browser bundle.
// Access is enforced by Row Level Security in the database. Env vars override these if set.
const DEFAULT_URL = 'https://mlpabdwevohjbmuoxvvi.supabase.co'
const DEFAULT_KEY = 'sb_publishable_2wbw9LyOdvjFOm0AvXf-KQ_oM3FQTcn'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || DEFAULT_URL
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || DEFAULT_KEY

export const isConfigured = Boolean(url && key)

// "Keep me signed in": the session lives in localStorage (survives closing the app) unless the
// person unticks it on the login screen, in which case it lives in sessionStorage for this visit only.
const REMEMBER_KEY = 'zv-remember'
export function setRemember(on: boolean) {
  try {
    localStorage.setItem(REMEMBER_KEY, on ? '1' : '0')
  } catch {
    /* storage blocked: nothing to remember */
  }
}
export function getRemember(): boolean {
  try {
    return localStorage.getItem(REMEMBER_KEY) !== '0'
  } catch {
    return true
  }
}
const sessionStore = {
  getItem: (k: string) => {
    try {
      return (getRemember() ? localStorage : sessionStorage).getItem(k)
    } catch {
      return null
    }
  },
  setItem: (k: string, v: string) => {
    try {
      ;(getRemember() ? localStorage : sessionStorage).setItem(k, v)
    } catch {
      /* ignore */
    }
  },
  removeItem: (k: string) => {
    try {
      localStorage.removeItem(k)
      sessionStorage.removeItem(k)
    } catch {
      /* ignore */
    }
  },
}

export const supabase = createClient(url ?? 'http://localhost:54321', key ?? 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: sessionStore },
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
