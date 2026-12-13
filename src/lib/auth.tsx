import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import type { ClinicSettings, Department, Doctor, Profile } from './types'

interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  isOwner: boolean
  departments: Department[]
  settings: ClinicSettings | null
  doctors: Doctor[]
  refreshRefs: () => Promise<void>
  recovering: boolean
  endRecovery: () => void
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [departments, setDepartments] = useState<Department[]>([])
  const [settings, setSettings] = useState<ClinicSettings | null>(null)
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [recovering, setRecovering] = useState(false)

  const refreshRefs = useCallback(async () => {
    const [d, s, doc] = await Promise.all([
      supabase.from('departments').select('*').order('code'),
      supabase.from('clinic_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('doctors').select('*').order('name'),
    ])
    if (d.data) setDepartments(d.data as Department[])
    if (s.data) setSettings(s.data as ClinicSettings)
    if (doc.data) setDoctors(doc.data as Doctor[])
  }, [])

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null)
      setLoading(false)
      return
    }
    const { data } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle()
    setProfile((data as Profile) ?? { id: s.user.id, email: s.user.email ?? null, full_name: null, role: null })
    if (data?.role) await refreshRefs()
    setLoading(false)
  }, [refreshRefs])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      loadProfile(data.session)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        setLoading(true)
        loadProfile(s)
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [loadProfile])

  const signOut = async () => {
    // After a deliberate sign-out, ask before using the saved login again.
    navigator.credentials?.preventSilentAccess?.().catch(() => {})
    await supabase.auth.signOut()
  }

  return (
    <Ctx.Provider
      value={{
        session,
        profile,
        loading,
        isOwner: profile?.role === 'owner',
        departments,
        settings,
        doctors,
        refreshRefs,
        recovering,
        endRecovery: () => setRecovering(false),
        signOut,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth outside provider')
  return v
}
