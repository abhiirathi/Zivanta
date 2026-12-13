import { useEffect, useState } from 'react'
import { IconDownload } from './icons'
import InstallGuide from './InstallGuide'
import { Modal } from './ui'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
let justInstalled = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    justInstalled = true
    notify()
  })
}

export function isInstalled(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
}

/** Live state of the browser's own install prompt (Android Chrome / Edge / Samsung, desktop Chrome / Edge). */
export function useInstallPrompt() {
  const [, force] = useState(0)
  useEffect(() => {
    const l = () => force((n) => n + 1)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  return {
    canPrompt: deferred !== null,
    installed: isInstalled(),
    justInstalled,
    async prompt(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
      if (!deferred) return 'unavailable'
      const ev = deferred
      await ev.prompt()
      const { outcome } = await ev.userChoice
      deferred = null
      if (outcome === 'accepted') justInstalled = true
      notify()
      return outcome
    },
  }
}

/** "Install app" button: the native prompt where the browser offers one, otherwise a guide for this exact phone and browser. */
export default function InstallApp({ className = 'btn', label = 'Install app' }: { className?: string; label?: string }) {
  const { canPrompt, installed, justInstalled, prompt } = useInstallPrompt()
  const [help, setHelp] = useState(false)

  if (installed || justInstalled) return null

  async function install() {
    if (canPrompt) await prompt()
    else setHelp(true)
  }

  return (
    <>
      <button type="button" className={className} onClick={install}>
        <IconDownload /> {label}
      </button>
      {help && (
        <Modal title="Install Zivanta" onClose={() => setHelp(false)}>
          <InstallGuide />
        </Modal>
      )}
    </>
  )
}
