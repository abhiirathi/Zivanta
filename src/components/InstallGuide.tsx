import { useMemo, useState, type ReactNode } from 'react'
import { chromeIntentUrl, detectEnv, installUrl, safariUrl, type DeviceEnv } from '../lib/platform'
import { IconCheck, IconDownload, IconInfo } from './icons'
import QrCode from './QrCode'

const ShareGlyph = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="Share" style={{ verticalAlign: '-3px' }}>
    <path d="M12 3v12M8 7l4-4 4 4" />
    <path d="M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1" />
  </svg>
)

const Key = ({ children }: { children: ReactNode }) => (
  <b style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 7px', borderRadius: 6, background: 'var(--sunken)', border: '1px solid var(--line)', fontWeight: 600, whiteSpace: 'nowrap' }}>
    {children}
  </b>
)

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="install-steps">
      {items.map((it, i) => (
        <li key={i}>
          <span className="install-step-n">{i + 1}</span>
          <span>{it}</span>
        </li>
      ))}
    </ol>
  )
}

function CopyLink() {
  const [done, setDone] = useState(false)
  async function copy() {
    const url = installUrl()
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const t = document.createElement('textarea')
      t.value = url
      document.body.appendChild(t)
      t.select()
      document.execCommand('copy')
      t.remove()
    }
    setDone(true)
    setTimeout(() => setDone(false), 2500)
  }
  return (
    <button type="button" className="btn btn-block" onClick={copy}>
      {done ? (
        <>
          <IconCheck /> Link copied
        </>
      ) : (
        'Copy link'
      )}
    </button>
  )
}

/** Step-by-step install help for the exact phone and browser this page is open in. */
export default function InstallGuide({ env: given }: { env?: DeviceEnv }) {
  const env = useMemo(() => given ?? detectEnv(), [given])
  const { os, browser, inApp } = env

  if (inApp && os === 'android') {
    return (
      <div className="stack">
        <Note>You're in {inApp}'s built-in browser, which can't install apps. Open this page in Chrome to install.</Note>
        <a className="btn btn-primary btn-block btn-lg" href={chromeIntentUrl()}>
          Open in Chrome
        </a>
        <CopyLink />
        <p className="small muted">Nothing happened? Tap <Key>⋮</Key> at the top and choose <b>Open in Chrome</b>, or paste the copied link into Chrome.</p>
      </div>
    )
  }

  if (inApp && os === 'ios') {
    return (
      <div className="stack">
        <Note>You're in {inApp}'s built-in browser, which can't add apps to the Home Screen. Open this page in Safari.</Note>
        <a className="btn btn-primary btn-block btn-lg" href={safariUrl()}>
          Open in Safari
        </a>
        <CopyLink />
        <p className="small muted">Nothing happened? Tap <Key>⋯</Key> or the compass icon and choose <b>Open in Safari</b>, or paste the copied link into Safari.</p>
      </div>
    )
  }

  if (os === 'ios') return <IosInstall browser={browser} />

  if (os === 'android') {
    if (browser === 'samsung') {
      return (
        <Steps
          items={[
            <>Tap the install icon in the address bar, or open the menu <Key>≡</Key> at the bottom.</>,
            <>Choose <b>Add page to</b> → <b>Apps screen</b> or <b>Home screen</b>.</>,
            <>Open <b>Zivanta</b> from its new icon.</>,
          ]}
        />
      )
    }
    if (browser === 'chrome' || browser === 'edge') {
      return (
        <Steps
          items={[
            <>Tap the menu <Key>⋮</Key> at the top right.</>,
            <>Tap <b>Install app</b> (or <b>Add to home screen</b> → <b>Install</b>).</>,
            <>Open <b>Zivanta</b> from your app drawer or home screen.</>,
          ]}
        />
      )
    }
    return (
      <div className="stack">
        <Note>Installing works best in Chrome.</Note>
        <a className="btn btn-primary btn-block btn-lg" href={chromeIntentUrl()}>
          Open in Chrome
        </a>
        <CopyLink />
      </div>
    )
  }

  // Desktop: send the phone here, and explain installing on this computer.
  return (
    <div className="stack">
      <div className="install-qr">
        <QrCode value={installUrl()} label="QR code that opens the Zivanta install page" />
        <div className="stack" style={{ gap: 6 }}>
          <h3>Install on a phone</h3>
          <p className="muted small">Scan this with the phone's camera. The page that opens shows the right steps for that phone.</p>
          <p className="mono small" style={{ wordBreak: 'break-all' }}>{installUrl().replace(/^https?:\/\//, '')}</p>
        </div>
      </div>
      <div className="divider" />
      <div className="stack" style={{ gap: 6 }}>
        <h3>Install on this computer</h3>
        <p className="muted small">
          {browser === 'safari'
            ? 'In Safari, choose File → Add to Dock.'
            : 'In Chrome or Edge, click the install icon at the right end of the address bar, or open the browser menu and choose Install Zivanta.'}
        </p>
      </div>
    </div>
  )
}

function Note({ children }: { children: ReactNode }) {
  return (
    <div className="notice info">
      <IconInfo />
      <div>{children}</div>
    </div>
  )
}

export const IOS_PROFILE = '/downloads/zivanta.mobileconfig'

/** iPhone / iPad: download a profile that puts Zivanta on the Home Screen, then approve it in Settings. */
function IosInstall({ browser }: { browser: DeviceEnv['browser'] }) {
  const [started, setStarted] = useState(false)
  return (
    <div className="stack">
      <a className="btn btn-primary btn-block btn-lg" href={IOS_PROFILE} onClick={() => setStarted(true)}>
        <IconDownload /> Download for iPhone
      </a>
      {browser !== 'safari' && <p className="small muted">If the download doesn't start, open this page in Safari and tap the button again.</p>}
      <div className={started ? 'install-next is-on' : 'install-next'}>
        <h3 style={{ marginBottom: 10 }}>{started ? 'Now finish in Settings' : 'After you tap Download'}</h3>
        <Steps
          items={[
            <>Tap <b>Allow</b>, then <b>Close</b>.</>,
            <>Open the <b>Settings</b> app and tap <b>Profile Downloaded</b> near the top. (Or Settings → General → VPN &amp; Device Management.)</>,
            <>Tap <b>Install</b>, enter your iPhone passcode, then tap <b>Install</b> again.</>,
            <>Zivanta is now on your Home Screen. Open it and sign in.</>,
          ]}
        />
      </div>
      <details className="install-alt">
        <summary>Other way: Add to Home Screen</summary>
        <Steps
          items={[
            <>In Safari, tap <Key><ShareGlyph /> Share</Key>. On iOS 26, tap <Key>⋯</Key> first, then Share.</>,
            <>Tap <b>Add to Home Screen</b> (under <b>View More</b> if hidden), keep <b>Open as Web App</b> on, then tap <b>Add</b>.</>,
          ]}
        />
      </details>
    </div>
  )
}
