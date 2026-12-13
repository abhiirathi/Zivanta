import { useState, type FormEvent } from 'react'
import InstallApp from '../components/InstallApp'
import { IconInfo, Logo } from '../components/icons'
import { ErrorNote, Field } from '../components/ui'
import { errMsg, supabase } from '../lib/supabase'
import { cleanUsername, isValidUsername, usernameToEmail } from '../lib/username'

type Mode = 'signin' | 'setup'

export default function Login() {
  const [mode, setMode] = useState<Mode>('signin')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setInfo('')
    const u = cleanUsername(username)
    if (!isValidUsername(u)) return setError('Usernames are 3–32 characters: letters, numbers, dot, dash or underscore.')
    setBusy(true)
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(u), password })
        if (error) throw error
      } else {
        if (password.length < 8) throw new Error('Use a password of at least 8 characters.')
        if (password !== confirm) throw new Error('The two passwords do not match.')
        const { data, error } = await supabase.auth.signUp({ email: usernameToEmail(u), password, options: { data: { full_name: u } } })
        if (error) throw error
        if (!data.session) {
          setInfo('Login created, but Supabase is still asking for email confirmation. Turn off "Confirm email" in Supabase (Authentication → Sign In / Providers → Email), then sign in.')
          setMode('signin')
        }
      }
    } catch (e) {
      const m = errMsg(e)
      if (m === 'Invalid login credentials') setError('Username or password is incorrect.')
      else if (/already registered|already exists/i.test(m)) setError('This username already has a login. Sign in instead.')
      else if (/confirm|not authorized|sending/i.test(m)) setError('Supabase is still set to confirm emails. Turn off "Confirm email" under Authentication → Sign In / Providers → Email, then try again.')
      else setError(m)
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
            <h1>{mode === 'signin' ? 'Sign in' : 'Create a login'}</h1>
            <p className="muted" style={{ marginTop: 6 }}>
              {mode === 'signin' ? 'Welcome back to Zivanta.' : 'Only usernames added by the owner get access.'}
            </p>
          </div>

          <Field label="Username">
            <input
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
          <Field label="Password" hint={mode === 'setup' ? 'at least 8 characters' : undefined}>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
            />
          </Field>
          {mode === 'setup' && (
            <Field label="Confirm password">
              <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" />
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
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create login'}
          </button>

          <div className="row between">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setMode(mode === 'signin' ? 'setup' : 'signin'); setError(''); setInfo('') }}>
              {mode === 'signin' ? 'First time? Create login' : 'Back to sign in'}
            </button>
            <InstallApp className="btn btn-ghost btn-sm" />
          </div>
        </form>
      </section>
    </div>
  )
}
