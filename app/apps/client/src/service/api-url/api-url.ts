/**
 * API URL configuration service for mobile platforms
 * Stores the API URL in localStorage since we need it before connecting to the server
 * Supports auth URLs like: http://server:3000/api/auth/user/usr_TOKEN
 */

import { stashChatKeysOfLink } from '~/features/chat-keys/service/stashChatKeysOfLink'
import { forgetJoinedDevice } from '~/features/phone-join/service/joinedDevice'
import {
  forgetRemotePairing,
  getRemotePairing,
  keepRemotePairing,
  type RemotePairing,
  storeRemotePairing,
} from '~/features/remote-access/service/remotePairing'
import { apiFetch } from '~/utils/apiFetch'
import { pastedLink } from '~/utils/pastedLink'
import { toSafeHttpUrl } from '~/utils/toSafeHttpUrl'
import { USER_AUTH_STORAGE_KEY } from './userToken'

const API_URL_STORAGE_KEY = 'church-hub-api-url'

// Pattern to match auth URL: /api/auth/user/{token}
// Token uses base64url encoding which includes A-Za-z0-9_- characters
const AUTH_URL_PATTERN = /\/api\/auth\/user\/(usr_[A-Za-z0-9_-]+)$/

/**
 * Parses an auth URL to extract base URL and user token
 * Input: http://192.168.88.12:3000/api/auth/user/usr_exampleToken123
 * Returns: { baseUrl: 'http://192.168.88.12:3000', userToken: 'usr_exampleToken123' }
 */
export function parseAuthUrl(link: string): {
  baseUrl: string
  userToken: string | null
} {
  // The fragment (#remote=…, remote access) is the phone's, not the server's.
  const url = link.split('#')[0] ?? ''
  const match = url.match(AUTH_URL_PATTERN)
  if (match) {
    const userToken = match[1]
    const baseUrl = url.replace(AUTH_URL_PATTERN, '')
    return { baseUrl, userToken }
  }
  // Not an auth URL, treat as base URL
  return { baseUrl: url.replace(/\/+$/, ''), userToken: null }
}

/** `url` as an http(s) base URL without a trailing slash, or null. */
function toSafeBaseUrl(url: string): string | null {
  return toSafeHttpUrl(url)?.replace(/\/+$/, '') ?? null
}

/**
 * Gets the stored API URL from localStorage
 * Returns null if no URL is configured, or if the stored value is not an
 * http(s) URL (it is loaded into media elements and fetched).
 */
export function getStoredApiUrl(): string | null {
  if (typeof window === 'undefined') return null

  try {
    const storedUrl = localStorage.getItem(API_URL_STORAGE_KEY)
    return storedUrl ? toSafeBaseUrl(storedUrl) : null
  } catch {
    return null
  }
}

/**
 * Saves the API URL and optional user token to localStorage
 * Also sets the user_auth cookie if a token is provided
 */
export function setApiUrl(pasted: string): void {
  if (typeof window === 'undefined') return

  try {
    const url = pastedLink(pasted)
    const { baseUrl, userToken } = parseAuthUrl(url)
    const safeBaseUrl = toSafeBaseUrl(baseUrl)
    if (!safeBaseUrl) return

    // Store base URL
    localStorage.setItem(API_URL_STORAGE_KEY, safeBaseUrl)
    // And how to find the computer away from the church Wi-Fi, if it says
    storeRemotePairing(url)
    // And the church's chat keys, kept once the server accepts the token
    stashChatKeysOfLink(url, userToken)

    // Store and set user token if present
    if (userToken) {
      localStorage.setItem(USER_AUTH_STORAGE_KEY, userToken)
      // Set cookie for API authentication
      document.cookie = `user_auth=${userToken}; path=/; SameSite=Lax`
    }
  } catch {
    // Silently fail - storage errors are not critical
  }
}

/**
 * The phone leaves its computer (signing out: it has no account picker to
 * land on): it forgets the address, its token, how to reach the computer
 * away from the church Wi-Fi and the invite's device, so its next start
 * asks for a computer again instead of signing back in.
 */
export function forgetComputer(): void {
  localStorage.removeItem(API_URL_STORAGE_KEY)
  localStorage.removeItem(USER_AUTH_STORAGE_KEY)
  forgetRemotePairing()
  forgetJoinedDevice()
  document.cookie = 'user_auth=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT'
}

/** A computer the phone connects to, as `setApiUrl` stores it. */
export interface StoredComputer {
  apiUrl: string
  token: string | null
  pairing: RemotePairing | null
}

/** The computer this phone connects to now, or null when it has none. */
export function getStoredComputer(): StoredComputer | null {
  const apiUrl = getStoredApiUrl()
  if (!apiUrl) return null
  return {
    apiUrl,
    token: localStorage.getItem(USER_AUTH_STORAGE_KEY),
    pairing: getRemotePairing(),
  }
}

/**
 * Makes a remembered computer the one the phone connects to (an account
 * switched to, features/phone-accounts): its address, token and pairing
 * replace the current ones, as a scanned code's would.
 */
export function storeComputer({ apiUrl, token, pairing }: StoredComputer) {
  forgetComputer()
  localStorage.setItem(API_URL_STORAGE_KEY, apiUrl)
  if (pairing) keepRemotePairing(pairing)
  if (!token) return
  localStorage.setItem(USER_AUTH_STORAGE_KEY, token)
  document.cookie = `user_auth=${token}; path=/; SameSite=Lax`
}

/**
 * Validates a URL string
 * Returns true if the URL is valid HTTP/HTTPS
 */
export function isValidApiUrl(url: string): boolean {
  try {
    const { baseUrl } = parseAuthUrl(url)
    const parsed = new URL(baseUrl)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/** What a Church Hub server answers on `/ping`, and no other site. */
async function isPong(response: Response): Promise<boolean> {
  const body = (await response.json().catch(() => null)) as {
    data?: unknown
  } | null
  return body?.data === 'pong'
}

/** How testing a server's address went. */
interface ConnectionTestResult {
  success: boolean
  /** The address answered, but not as a Church Hub server (a web page). */
  notChurchHub?: boolean
  error?: string
}

/**
 * Tests connection to the API by pinging its `/ping`, which must answer
 * as Church Hub does: a website answers any path with its page, so a
 * link to one (an invite to the web app) never reads as a server.
 * If the URL contains an auth token, it is kept for the server's requests.
 */
export async function testApiConnection(
  url: string,
): Promise<ConnectionTestResult> {
  try {
    const { baseUrl, userToken } = parseAuthUrl(url)

    // Test basic connectivity
    const pingResponse = await apiFetch(`${baseUrl}/ping`, {
      method: 'GET',
    })

    if (!pingResponse.ok) {
      return { success: false, error: `Server returned ${pingResponse.status}` }
    }
    if (!(await isPong(pingResponse))) {
      return { success: false, notChurchHub: true }
    }

    // If there's a user token, save it
    if (userToken) {
      document.cookie = `user_auth=${userToken}; path=/; SameSite=Lax`
      localStorage.setItem(USER_AUTH_STORAGE_KEY, userToken)
    }

    return { success: true }
  } catch (error) {
    if (error instanceof Error) {
      return { success: false, error: `${error.name}: ${error.message}` }
    }
    return { success: false, error: 'Unknown error occurred' }
  }
}
