/**
 * The user's auth token: sent by the desktop app as an `X-User-Auth`
 * header, kept in memory by the web app. Apart from the API URL's code
 * (api-url.ts) so the web app's entry reads it without that code.
 */
export const USER_AUTH_STORAGE_KEY = 'church-hub-user-auth'
/** Who this device's sign-in is, as the church computer last said (rememberedUser.ts). */
export const SIGNED_IN_USER_STORAGE_KEY = 'church-hub-signed-in-user'

/**
 * The web app keeps its session in memory only: a phone stores no login,
 * it signs in again on each start (T-175).
 */
const SESSION_IN_MEMORY = import.meta.env.VITE_PUBLIC_APP === '1'
let sessionToken: string | null = null

/** This page is read by anyone on the network: withholdUserToken. */
let withheld = false

/**
 * From now on this page has no sign-in, and leaves the browser's as it is
 * for its other tabs: a livestream screen drawn with no encryption, whose
 * every request anyone on the church network can read.
 */
export function withholdUserToken(): void {
  withheld = true
}

const storedListeners = new Set<(token: string | null) => void>()

/** Calls `listener` each time this window signs in (its token) or out (null). */
export function onUserTokenStored(
  listener: (token: string | null) => void,
): void {
  storedListeners.add(listener)
}

const tellStored = (token: string | null) => {
  for (const listener of storedListeners) listener(token)
}

/**
 * Gets the stored user auth token from localStorage
 */
export function getStoredUserToken(): string | null {
  if (withheld) return null
  if (SESSION_IN_MEMORY) return sessionToken
  if (typeof window === 'undefined') return null

  try {
    return localStorage.getItem(USER_AUTH_STORAGE_KEY)
  } catch {
    return null
  }
}

/**
 * Persists the user auth token (used by the desktop app to send it as an
 * `X-User-Auth` header, since the cross-site `Secure` cookie can't be stored by
 * macOS WKWebView over http://localhost).
 */
export function setStoredUserToken(token: string): void {
  if (withheld) return
  tellStored(token)
  if (SESSION_IN_MEMORY) {
    sessionToken = token
    // Stored by a web app before T-175.
    localStorage.removeItem(USER_AUTH_STORAGE_KEY)
    return
  }
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(USER_AUTH_STORAGE_KEY, token)
  } catch {
    // Silently fail - storage errors are not critical
  }
}

/**
 * Clears the stored user auth token (on logout). Leaves the stored API URL
 * (mobile pairing) intact.
 */
export function clearStoredUserToken(): void {
  if (withheld) return
  sessionToken = null
  tellStored(null)
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(USER_AUTH_STORAGE_KEY)
  } catch {
    // Silently fail - storage errors are not critical
  }
}
