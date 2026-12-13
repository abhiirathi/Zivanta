import { useEffect, useState } from 'react'
import { IconDownload } from './icons'
import { Modal } from './ui'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    listeners.forEach((l) => l())
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    listeners.forEach((l) => l())
  })
}

export function isInstalled(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
}

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** "Install app" button: native prompt on Android / Chrome / Edge, step-by-step help on iPhone and others. */
export default function InstallApp({ className = 'btn', label = 'Install app' }: { className?: string; label?: string }) {
  const [, force] = useState(0)
  const [help, setHelp] = useState(false)
  useEffect(() => {
    const l = () => force((n) => n + 1)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])

  if (isInstalled()) return null

  async function install() {
    if (deferred) {
      await deferred.prompt()
      await deferred.userChoice
      deferred = null
      force((n) => n + 1)
    } else {
      setHelp(true)
    }
  }

  return (
    <>
      <button type="button" className={className} onClick={install}>
        <IconDownload /> {label}
      </button>
      {help && (
        <Modal title="Install Zivanta on this device" onClose={() => setHelp(false)}>
          {isIOS() ? (
            <ol className="stack" style={{ paddingLeft: 20, margin: 0 }}>
              <li>Open this page in <b>Safari</b>.</li>
              <li>Tap the <b>Share</b> button (square with an arrow) at the bottom.</li>
              <li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
              <li>Open Zivanta from the new icon on the home screen.</li>
            </ol>
          ) : (
            <ol className="stack" style={{ paddingLeft: 20, margin: 0 }}>
              <li>Open this page in <b>Chrome</b> or <b>Edge</b>.</li>
              <li>Open the browser menu <b>⋮</b> and choose <b>Install app</b> or <b>Add to Home screen</b>.</li>
              <li>On a computer you can also click the install icon at the right end of the address bar.</li>
              <li>Open Zivanta from the new icon.</li>
            </ol>
          )}
        </Modal>
      )}
    </>
  )
}
