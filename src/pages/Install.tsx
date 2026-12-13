import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconCheck, IconDownload } from '../components/icons'
import { useInstallPrompt } from '../components/InstallApp'
import InstallGuide from '../components/InstallGuide'
import { Spinner } from '../components/ui'
import { detectEnv } from '../lib/platform'

/** Public page (no login) that installs Zivanta on whatever device opens it. Share zivanta…/install with staff. */
export default function Install() {
  const env = useMemo(() => detectEnv(), [])
  const { canPrompt, installed, justInstalled, prompt } = useInstallPrompt()
  const promptBrowser = !env.inApp && env.os !== 'ios' && ['chrome', 'edge', 'samsung'].includes(env.browser)
  // Chrome fires its install event a moment after load; wait briefly before falling back to manual steps.
  const [waited, setWaited] = useState(!promptBrowser)
  useEffect(() => {
    if (waited) return
    const t = setTimeout(() => setWaited(true), 2500)
    return () => clearTimeout(t)
  }, [waited])

  const where = env.os === 'android' ? 'app drawer and home screen' : env.os === 'ios' ? 'Home Screen' : 'apps'

  let body
  if (installed) {
    body = (
      <>
        <Done title="Zivanta is installed" text="You're already in the app." />
        <Link to="/" className="btn btn-primary btn-block btn-lg">Open Zivanta</Link>
      </>
    )
  } else if (justInstalled) {
    body = (
      <>
        <Done title="Installed" text={`Find Zivanta in your ${where}, open it and sign in with your clinic username.`} />
        <Link to="/" className="btn btn-block">Continue in the browser</Link>
      </>
    )
  } else if (canPrompt) {
    body = (
      <>
        <button type="button" className="btn btn-primary btn-block btn-lg" onClick={() => void prompt()}>
          <IconDownload /> Install Zivanta
        </button>
        <p className="small muted" style={{ textAlign: 'center' }}>One tap. It appears in your {where} like any other app.</p>
        {env.os === 'desktop' && <InstallGuide env={env} />}
      </>
    )
  } else if (!waited) {
    body = (
      <div className="row" style={{ justifyContent: 'center', gap: 10, padding: '18px 0' }}>
        <Spinner /> <span className="muted">Getting the app ready…</span>
      </div>
    )
  } else {
    body = <InstallGuide env={env} />
  }

  return (
    <div className="install-wrap">
      <main className="card card-pad stack install-card">
        <div className="row" style={{ gap: 12 }}>
          <img src="/icon-192.png" width={52} height={52} alt="" style={{ borderRadius: 13, boxShadow: 'var(--shadow)' }} />
          <div>
            <div style={{ fontWeight: 650, fontSize: 17, letterSpacing: '-0.02em' }}>Zivanta Clinic</div>
            <div className="small muted">Dental · Derma · Hair</div>
          </div>
        </div>
        <div>
          <h1>Install the app</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            Zivanta opens full screen from its own icon, with no browser bar. Sign in once with your clinic username.
          </p>
        </div>
        {body}
        <div className="divider" />
        <Link to="/" className="small muted" style={{ textAlign: 'center' }}>
          Back to sign in
        </Link>
      </main>
    </div>
  )
}

function Done({ title, text }: { title: string; text: string }) {
  return (
    <div className="notice info" style={{ alignItems: 'center' }}>
      <IconCheck />
      <div>
        <b>{title}</b>
        <div>{text}</div>
      </div>
    </div>
  )
}
