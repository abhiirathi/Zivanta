// Logins are username + password. Supabase Auth needs an email, so each username
// maps to a fixed internal address that is never shown and never emailed.
const PREFIX = 'abhishek+zivanta.'
const DOMAIN = '@forbidn.in'

export function cleanUsername(u: string): string {
  return u.trim().toLowerCase()
}
export function isValidUsername(u: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(cleanUsername(u))
}
export function usernameToEmail(u: string): string {
  return `${PREFIX}${cleanUsername(u)}${DOMAIN}`
}
export function emailToUsername(email: string | null | undefined): string {
  if (!email) return ''
  const e = email.toLowerCase()
  if (e.startsWith(PREFIX) && e.endsWith(DOMAIN)) return e.slice(PREFIX.length, -DOMAIN.length)
  return email
}
