import { useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { IconLogout, Logo } from './components/icons'
import Layout from './components/Layout'
import { Field, Spinner, useToast } from './components/ui'
import { useAuth } from './lib/auth'
import { errMsg, isConfigured, supabase } from './lib/supabase'
import { emailToUsername } from './lib/username'
import Dashboard from './pages/Dashboard'
import Install from './pages/Install'
import Inventory from './pages/Inventory'
import Login from './pages/Login'
import NewVisit from './pages/NewVisit'
import PatientDetail from './pages/PatientDetail'
import Patients from './pages/Patients'
import Services from './pages/Services'
import Settings from './pages/Settings'
import Today from './pages/Today'
import VisitDetail from './pages/VisitDetail'
import Visits from './pages/Visits'

export default function App() {
  const { session, profile, loading, isOwner, signOut, recovering } = useAuth()
  const { pathname } = useLocation()

  // Public install page: works before login and without a database connection.
  if (pathname === '/install') return <Install />

  if (!isConfigured) {
    return (
      <div className="center-screen">
        <div className="card card-pad" style={{ maxWidth: 440 }}>
          <Logo />
          <h2 style={{ marginTop: 14 }}>Database not connected yet</h2>
          <p className="muted" style={{ marginTop: 8 }}>
            Set <span className="mono">VITE_SUPABASE_URL</span> and <span className="mono">VITE_SUPABASE_ANON_KEY</span> for this deployment.
          </p>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="center-screen">
        <Spinner />
      </div>
    )
  }

  if (!session) return <Login />
  if (recovering) return <SetPassword />

  if (!profile?.role) {
    return (
      <div className="center-screen" style={{ padding: 16 }}>
        <div className="card card-pad" style={{ maxWidth: 440 }}>
          <Logo />
          <h2 style={{ marginTop: 14 }}>Waiting for access</h2>
          <p className="muted" style={{ marginTop: 8 }}>
            You're signed in as <b>{emailToUsername(session.user.email)}</b>, but this username hasn't been given access yet. Ask the owner to add it under
            Settings → Team, then sign in again.
          </p>
          <button className="btn" style={{ marginTop: 18 }} onClick={signOut}>
            <IconLogout /> Sign out
          </button>
        </div>
      </div>
    )
  }

  const ownerOnly = (el: ReactNode) => (isOwner ? el : <Navigate to="/" replace />)

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Today />} />
        <Route path="dashboard" element={ownerOnly(<Dashboard />)} />
        <Route path="new" element={<NewVisit />} />
        <Route path="visits" element={<Visits />} />
        <Route path="visits/:id" element={<VisitDetail />} />
        <Route path="patients" element={<Patients />} />
        <Route path="patients/:id" element={<PatientDetail />} />
        <Route path="services" element={<Services />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="settings" element={ownerOnly(<Settings />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

function SetPassword() {
  const { endRecovery } = useAuth()
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  async function save() {
    if (pw.length < 8) return toast('Use at least 8 characters', true)
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) return toast(errMsg(error), true)
    toast('Password updated')
    endRecovery()
  }
  return (
    <div className="center-screen" style={{ padding: 16 }}>
      <div className="card card-pad stack" style={{ width: 'min(400px, 100%)' }}>
        <Logo />
        <h2>Set a new password</h2>
        <Field label="New password" hint="at least 8 characters">
          <input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" autoFocus />
        </Field>
        <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
      </div>
    </div>
  )
}
