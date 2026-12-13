export type OS = 'ios' | 'android' | 'desktop'
export type Browser = 'safari' | 'chrome' | 'edge' | 'samsung' | 'firefox' | 'other'

export interface DeviceEnv {
  os: OS
  browser: Browser
  /** Name of the app whose built-in browser this page is open in (WhatsApp, Instagram…), or null in a real browser. */
  inApp: string | null
}

const IN_APP: [RegExp, string][] = [
  [/WhatsApp/i, 'WhatsApp'],
  [/Instagram/i, 'Instagram'],
  [/FBAN|FBAV|FB_IAB|FBIOS/i, 'Facebook'],
  [/LinkedInApp/i, 'LinkedIn'],
  [/Snapchat/i, 'Snapchat'],
  [/Telegram/i, 'Telegram'],
  [/\bLine\//i, 'LINE'],
  [/GSA\//i, 'the Google app'],
  [/MicroMessenger/i, 'WeChat'],
]

export function detectEnv(): DeviceEnv {
  const ua = navigator.userAgent
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const android = /android/i.test(ua)
  const os: OS = ios ? 'ios' : android ? 'android' : 'desktop'

  let inApp: string | null = null
  for (const [re, name] of IN_APP) {
    if (re.test(ua)) {
      inApp = name
      break
    }
  }
  // Android WebViews carry "; wv)"; iOS WebViews have no "Safari/" token and are not a named browser.
  if (!inApp && android && /; wv\)/.test(ua)) inApp = 'this app'
  if (!inApp && ios && !/Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)) inApp = 'this app'

  let browser: Browser = 'other'
  if (/EdgA|EdgiOS|Edg\//.test(ua)) browser = 'edge'
  else if (/SamsungBrowser/.test(ua)) browser = 'samsung'
  else if (/CriOS|Chrome\//.test(ua)) browser = 'chrome'
  else if (/FxiOS|Firefox\//.test(ua)) browser = 'firefox'
  else if (/Safari\//.test(ua)) browser = 'safari'

  return { os, browser, inApp }
}

export const installUrl = () => `${window.location.origin}/install`

/** Opens the install page in Chrome from any Android app's built-in browser. */
export const chromeIntentUrl = () =>
  `intent://${window.location.host}/install#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(installUrl())};end`

/** Opens the install page in Safari from an in-app browser (iOS 17 and later). */
export const safariUrl = () => `x-safari-https://${window.location.host}/install`
