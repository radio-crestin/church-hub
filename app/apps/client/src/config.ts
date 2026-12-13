/**
 * Application configuration
 */

import {
  chosenPhoneMode,
  type PhoneMode,
} from './features/phone-start/service/phoneMode'
import { getStoredApiUrl } from './service/api-url'

/**
 * Default ports: the installed app keeps 3000 (phones and remote screens are
 * set up with it); the dev server (`bun dev`) runs on 3001, so both can run
 * at once without one taking over the other's port (T-096).
 */
const INSTALLED_APP_PORT = 3000
const DEV_SERVER_PORT = 3001

/**
 * The port of this window's own server:
 * 1. runtime port reported by the Tauri shell
 * 2. build-time VITE_SERVER_PORT / VITE_API_PORT (worktrees, review builds)
 * 3. 3001 in development, 3000 in a packaged build
 */
export function getServerPort(): number {
  if (typeof window !== 'undefined' && window.__serverConfig?.serverPort) {
    return window.__serverConfig.serverPort
  }
  const fromBuild = Number(
    import.meta.env.VITE_SERVER_PORT || import.meta.env.VITE_API_PORT,
  )
  if (fromBuild) return fromBuild
  return import.meta.env.DEV ? DEV_SERVER_PORT : INSTALLED_APP_PORT
}

/**
 * The web app's API (`bun run build:public`): a name that never resolves,
 * so only the tunnel installed for it answers: to the church PC over WebRTC,
 * or to the server running in this browser (features/browser-server).
 */
export const WEB_APP_API_ORIGIN = 'http://church-pc.invalid'

/** The web app (Cloudflare Pages), not the desktop app or its LAN page. */
export const isWebApp = import.meta.env.VITE_PUBLIC_APP === '1'

// Check if we're running in Tauri mode
const isTauriEnv =
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

/**
 * Returns true if running in Tauri context
 */
export function isTauri(): boolean {
  return isTauriEnv
}

/**
 * Checks if we're running on a mobile platform (iOS/Android) in Tauri
 * Note: iPadOS 13+ identifies as Mac in user agent, so we also check for touch support
 */
export function isMobile(): boolean {
  if (typeof window === 'undefined') return false
  if (!isTauriEnv) return false

  const ua = navigator.userAgent.toLowerCase()

  // Direct mobile detection
  if (
    ua.includes('iphone') ||
    ua.includes('ipad') ||
    ua.includes('ipod') ||
    ua.includes('android')
  ) {
    return true
  }

  // iPadOS 13+ detection: identifies as Mac but has touch support
  // This catches iPad in "desktop mode" which reports as Macintosh
  if (ua.includes('macintosh') && navigator.maxTouchPoints > 1) {
    return true
  }

  return false
}

/**
 * The phone app's first screen is due: no church computer stored, and
 * neither used without an account nor on the demo (features/phone-start).
 */
export function needsApiUrlConfiguration(): boolean {
  if (!isMobile()) return false
  return getStoredApiUrl() === null && chosenPhoneMode() === null
}

/**
 * The server the phone app runs itself, in this webview, with no church
 * computer stored: the guest's or the demo's (features/phone-start). Its
 * API is then the web app's, the same in-page server and tunnel.
 */
export function phoneServerMode(): PhoneMode | null {
  if (!isMobile() || getStoredApiUrl() !== null) return null
  return chosenPhoneMode()
}

/** The API is a server in this page: the web app's, or the phone's own. */
const apiInPage = () => isWebApp || phoneServerMode() !== null

/**
 * Gets the API host - uses the same hostname the client used to access the app
 * This ensures that if user accesses via 192.168.88.12:3000, API calls go to 192.168.88.12:3000
 * In Tauri desktop mode, always use localhost since the sidecar runs locally
 * In Tauri mobile mode, uses the stored API URL from localStorage
 */
function getApiHost(): string {
  // Tauri desktop loads the frontend from `http://tauri.localhost`, but the
  // bun sidecar binds to localhost:3000. Using `tauri.localhost` here makes
  // the browser reject every fetch / WebSocket because the document CSP only
  // whitelists `http://localhost:*` — see `tauri.conf.json` connect-src.
  // Force `localhost` so the URL matches CSP. CORS still works because the
  // server trusts the app webview's origin (and only the app's own origins).
  if (isTauriEnv && !isMobile()) {
    return 'localhost'
  }

  // Check for explicit env override first
  const envHost = import.meta.env.VITE_API_HOST
  if (envHost) return envHost

  // Use the same hostname the client used to access the app
  if (typeof window !== 'undefined' && window.location.hostname) {
    return window.location.hostname
  }

  // Fallback for SSR or non-browser environments
  return '127.0.0.1'
}

/**
 * Returns the base API URL
 * On mobile, uses the stored API URL from localStorage
 */
export function getApiUrl(): string | null {
  if (apiInPage()) return WEB_APP_API_ORIGIN

  // On mobile, use the stored API URL
  if (isMobile()) {
    const storedUrl = getStoredApiUrl()
    return storedUrl // Returns null if not configured
  }

  // Plain browser: the page is served by the API server itself (it proxies
  // Vite in dev and serves the built client in prod), so the page origin IS
  // the API origin — correct for any port without compile-time env.
  if (!isTauriEnv && typeof window !== 'undefined') {
    return window.location.origin
  }

  return `http://${getApiHost()}:${getServerPort()}`
}

/**
 * Returns the WebSocket URL
 * On mobile, derives from the stored API URL
 */
export function getWsUrl(): string | null {
  if (apiInPage()) return WEB_APP_API_ORIGIN.replace(/^http/, 'ws')

  // On mobile, derive WS URL from stored API URL
  if (isMobile()) {
    const storedUrl = getStoredApiUrl()
    if (!storedUrl) return null

    // Convert http(s):// to ws(s)://
    return storedUrl.replace(/^http/, 'ws')
  }

  // Plain browser: derive from the page origin (http → ws, https → wss),
  // same reasoning as getApiUrl.
  if (!isTauriEnv && typeof window !== 'undefined') {
    return window.location.origin.replace(/^http/, 'ws')
  }

  return `ws://${getApiHost()}:${getServerPort()}`
}

/**
 * Checks if the client is accessing from localhost
 * In Tauri desktop mode, always returns true since sidecar runs locally
 * In Tauri mobile mode, returns false since we connect to remote API
 * In the web app, returns false: its server is the church PC or this browser,
 * never a sidecar on this machine
 */
export function isLocalhost(): boolean {
  if (typeof window === 'undefined' || isWebApp) return false

  // On mobile, we're connecting to a remote API
  if (isMobile()) return false

  // In Tauri desktop, always treat as localhost
  if (isTauriEnv) return true

  const hostname = window.location.hostname.toLowerCase()
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname.startsWith('127.') ||
    hostname === 'tauri.localhost'
  )
}
