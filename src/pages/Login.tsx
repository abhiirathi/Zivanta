import { useEffect, useRef, useState, type FormEvent } from 'react'
import InstallApp from '../components/InstallApp'
import { IconInfo, Logo } from '../components/icons'
import { ErrorNote, Field } from '../components/ui'
import { errMsg, getRemember, setRemember, supabase } from '../lib/supabase'
import { cleanUsername, isValidUsername, usernameToEmail } from '../lib/username'

type Mode = 'signin' | 'setup'

export default function Login() {
  const [mode, setMode] = useState<Mode>('signin')
  const [username, setUsername] = useState(() => lastUser())
  const [password, setPassword] = useState('')
  const [remember, setRememberState] = useState(getRemember)
  const [showPw, setShowPw] = useState(false)
  const autoTried = useRef(false)

  // Android Chrome / Edge: offer the saved Zivanta login from the phone's password manager and sign straight in.
  useEffect(() => {
    if (autoTried.current || !hasPasswordCredential()) return
    autoTried.current = true
    navigator.credentials
      .get({ password: true, mediation: 'optional' } as CredentialRequestOptions)
      .then((c) => {
        const cred = c as (Credential & { password?: string }) | null
        if (cred?.type === 'password' && cred.password) {
          setUsername(cred.id)
          setPassword(cred.password)
          void signIn(cred.id, cred.password, true)
        }
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function signIn(u: string, pw: string, keep: boolean) {
    setError('')
    setBusy(true)
    try {
      setRemember(keep)
      const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(u), password: pw })
      if (error) throw error
      afterLogin(u, pw, keep)
    } catch (e) {
      const m = errMsg(e)
      setError(m === 'Invalid login credentials' ? 'Username or password is incorrect.' : m)
    } finally {
      setBusy(false)
    }
  }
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
      setRemember(remember)
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(u), password })
        if (error) throw error
        afterLogin(u, password, remember)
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
              id="username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
          <Field label="Password" hint={mode === 'setup' ? 'at least 8 characters' : undefined}>
            <div className="pw-wrap">
              <input
                className="input"
                id="password"
                name="password"
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
              />
              <button type="button" className="pw-toggle" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                {showPw ? 'Hide' : 'Show'}
              </button>
            </div>
          </Field>
          {mode === 'setup' && (
            <Field label="Confirm password">
              <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" />
            </Field>
          )}

          <label className="check">
            <input type="checkbox" checked={remember} onChange={(e) => setRememberState(e.target.checked)} />
            <span>
              Keep me signed in on this device
              <span className="tiny muted" style={{ display: 'block' }}>Untick on a shared computer.</span>
            </span>
          </label>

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

const LAST_USER = 'zv-last-user'
function lastUser(): string {
  try {
    return localStorage.getItem(LAST_USER) ?? ''
  } catch {
    return ''
  }
}
function hasPasswordCredential(): boolean {
  return typeof window !== 'undefined' && 'PasswordCredential' in window && !!navigator.credentials
}

/** Remember the username, and on Android ask the phone's password manager to save the login. iPhone saves it through Keychain from the form itself. */
function afterLogin(u: string, pw: string, keep: boolean) {
  try {
    if (keep) localStorage.setItem(LAST_USER, u)
    else localStorage.removeItem(LAST_USER)
  } catch {
    /* ignore */
  }
  if (keep && hasPasswordCredential()) {
    const PC = (window as unknown as { PasswordCredential: new (d: { id: string; password: string; name?: string }) => Credential }).PasswordCredential
    navigator.credentials.store(new PC({ id: u, password: pw, name: `Zivanta · ${u}` })).catch(() => {})
  }
}
