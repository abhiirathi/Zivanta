import { useState, type FormEvent } from 'react'
import { IconInfo, Logo } from '../components/icons'
import { ErrorNote, Field } from '../components/ui'
import { errMsg, supabase } from '../lib/supabase'

type Mode = 'signin' | 'signup' | 'reset'

export default function Login() {
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setInfo('')
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() }, emailRedirectTo: window.location.origin },
        })
        if (error) throw error
        if (!data.session) setInfo('Check your email and tap the confirmation link, then sign in here.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
        if (error) throw error
        setInfo('If this email is registered, a password reset link is on its way.')
      }
    } catch (e) {
      const m = errMsg(e)
      setError(m === 'Invalid login credentials' ? 'Email or password is incorrect.' : m)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <section className="auth-side">
        <div className="row" style={{ gap: 10 }}>
          <span style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(255,255,255,0.14)', display: 'grid', placeItems: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M5 5h14L5 19h14" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="18.5" cy="5.5" r="2.2" fill="#9fd8c9" />
            </svg>
          </span>
          <span style={{ fontWeight: 650, fontSize: 18, letterSpacing: '-0.02em' }}>Zivanta</span>
        </div>
        <div>
          <h2>Dental, derma and hair care, run from one desk.</h2>
          <p>OPD slips, treatments, stock and the day's numbers in one place for the front desk and the owner.</p>
        </div>
        <div className="small" style={{ color: 'rgba(255,255,255,0.6)' }}>Staff access only</div>
      </section>

      <section className="auth-form">
        <form className="auth-card stack" onSubmit={submit}>
          <div className="show-sm">
            <Logo />
          </div>
          <div>
            <h1>{mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create your account' : 'Reset password'}</h1>
            <p className="muted" style={{ marginTop: 6 }}>
              {mode === 'signup'
                ? 'Use the email the owner added for you.'
                : mode === 'reset'
                  ? "We'll email you a link to set a new password."
                  : 'Welcome back to Zivanta.'}
            </p>
          </div>

          {mode === 'signup' && (
            <Field label="Your name">
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
            </Field>
          )}
          <Field label="Email">
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" inputMode="email" />
          </Field>
          {mode !== 'reset' && (
            <Field label="Password" hint={mode === 'signup' ? 'at least 8 characters' : undefined}>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === 'signup' ? 8 : undefined}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              />
            </Field>
          )}

          {error && <ErrorNote>{error}</ErrorNote>}
          {info && (
            <div className="notice info">
              <IconInfo />
              <div>{info}</div>
            </div>
          )}

          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
          </button>

          <div className="row between small">
            {mode === 'signin' ? (
              <>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode('signup')}>
                  First time? Create account
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode('reset')}>
                  Forgot password
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode('signin')}>
                Back to sign in
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  )
}
