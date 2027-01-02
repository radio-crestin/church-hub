import { getServerPort, isMobile, isTauri } from '~/config'
import { isOpenPage } from '~/features/direct-link'
import { currentPhoneAccount } from '~/features/phone-accounts/service/currentPhoneAccount'
import { signOutPhoneAccount } from '~/features/phone-accounts/service/signOutPhoneAccount'
import { isComputerPage } from '~/features/public-app/service/pairedComputer'
import {
  clearStoredUserToken,
  forgetComputer,
  setStoredUserToken,
} from '~/service/api-url'
import { fetcher } from '../../../utils/fetcher'

/**
 * The packaged desktop app (macOS WKWebView) can't store the cross-site
 * `Secure` session cookie, so it authenticates by persisting the user token and
 * sending it as an `X-User-Auth` header instead. This only applies to desktop
 * Tauri — mobile pairs via an auth URL, and the browser uses the cookie.
 */
function isDesktopTauri(): boolean {
  return isTauri() && !isMobile()
}

import type {
  CreateUserInput,
  CreateUserResult,
  CurrentUser,
  LocalUser,
  Permission,
  RoleWithPermissions,
  UpdateUserInput,
  UserWithPermissions,
} from '../types'

interface ApiResponse<T> {
  data: T
}

/**
 * Fetches all users
 */
export async function getAllUsers(): Promise<UserWithPermissions[]> {
  const response =
    await fetcher<ApiResponse<UserWithPermissions[]>>('/api/users')
  return response.data
}

/**
 * Fetches a user by ID
 */
export async function getUserById(
  id: number,
): Promise<UserWithPermissions | null> {
  try {
    const response = await fetcher<ApiResponse<UserWithPermissions>>(
      `/api/users/${id}`,
    )
    return response.data
  } catch {
    return null
  }
}

/**
 * Creates a new user
 */
export async function createUser(
  input: CreateUserInput,
): Promise<CreateUserResult> {
  const response = await fetcher<ApiResponse<CreateUserResult>>('/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  return response.data
}

/**
 * Updates a user
 */
export async function updateUser(
  id: number,
  input: UpdateUserInput,
): Promise<UserWithPermissions> {
  const response = await fetcher<ApiResponse<UserWithPermissions>>(
    `/api/users/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  )
  return response.data
}

/**
 * Deletes a user
 */
export async function deleteUser(id: number): Promise<boolean> {
  const response = await fetcher<ApiResponse<{ success: boolean }>>(
    `/api/users/${id}`,
    { method: 'DELETE' },
  )
  return response.data.success
}

/**
 * Updates user permissions
 */
export async function updateUserPermissions(
  id: number,
  permissions: Permission[],
): Promise<UserWithPermissions> {
  const response = await fetcher<ApiResponse<UserWithPermissions>>(
    `/api/users/${id}/permissions`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ permissions }),
    },
  )
  return response.data
}

/**
 * Sets user role
 */
export async function setUserRole(
  id: number,
  roleId: number | null,
): Promise<UserWithPermissions> {
  const response = await fetcher<ApiResponse<UserWithPermissions>>(
    `/api/users/${id}/role`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleId }),
    },
  )
  return response.data
}

/**
 * Regenerates a user token
 */
export async function regenerateUserToken(
  id: number,
): Promise<CreateUserResult> {
  const response = await fetcher<ApiResponse<CreateUserResult>>(
    `/api/users/${id}/regenerate-token`,
    { method: 'POST' },
  )
  return response.data
}

/**
 * Fetches all available roles
 */
export async function getAllRoles(): Promise<RoleWithPermissions[]> {
  const response =
    await fetcher<ApiResponse<RoleWithPermissions[]>>('/api/roles')
  return response.data
}

/**
 * Fetches current authenticated user info.
 * Returns null when no session is active (server reachable but signed out).
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const response = await fetcher<
    ApiResponse<CurrentUser | null> & { token?: string }
  >('/api/auth/me')
  // The desktop window's sign-in from before the network was encrypted.
  if (response.token && isDesktopTauri()) setStoredUserToken(response.token)
  return response.data ?? null
}

/**
 * Fetches the minimal user list for the local login screen.
 */
export async function getLocalUsers(): Promise<LocalUser[]> {
  const response = await fetcher<ApiResponse<LocalUser[]>>(
    '/api/auth/local-users',
  )
  return response.data
}

export interface LoginResult {
  user: CurrentUser | null
  /** The user auth token (localhost only) — persisted on desktop Tauri. */
  token?: string
}

/**
 * Thrown by {@link login} when a passwordless account signs in from another
 * device on the LAN: the server now shows a pairing code in the desktop app,
 * which the user must send back with `pairingId`.
 */
export class PairingRequiredError extends Error {
  constructor(readonly pairingId: string) {
    super('pairing_required')
  }
}

/** The account got too many wrong passwords or codes: wait a few minutes. */
export class TooManyAttemptsError extends Error {
  constructor() {
    super('too_many_attempts')
  }
}

/**
 * The sign-in this page keeps itself, where no cookie of the computer's
 * reaches it: on the open page one of its own, which never opens a terminal;
 * on a paired computer's page (the hub's) the account's.
 */
function signInKept(): 'page' | 'app' | undefined {
  if (isOpenPage()) return 'page'
  return isComputerPage() ? 'app' : undefined
}

/**
 * Logs in as a local user, establishing the session cookie.
 * Throws when credentials are rejected, or {@link PairingRequiredError} when a
 * pairing code is needed.
 */
export async function login(
  userId: number,
  password?: string,
  pairing?: { pairingId: string; code: string },
): Promise<LoginResult> {
  const response = await fetcher<
    Partial<ApiResponse<CurrentUser | null>> & {
      token?: string
      error?: string
      pairingId?: string
    }
  >('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, password, ...pairing, keep: signInKept() }),
  })
  // The server returns `{ data, token }` on success and `{ error }` on failure
  // (e.g. 401 for wrong credentials). The shared fetcher does not throw on
  // non-ok responses, so we surface failures here ourselves.
  if (response.error === 'pairing_required' && response.pairingId) {
    throw new PairingRequiredError(response.pairingId)
  }
  if (response.error === 'too_many_attempts') throw new TooManyAttemptsError()
  if (response.error || !response.data) {
    throw new Error(response.error ?? 'Invalid credentials')
  }
  // Kept where no cookie reaches the server, so subsequent requests (the
  // immediate `refresh()` → /api/auth/me too) sign in with X-User-Auth: the
  // desktop app's WKWebView can't store it, the encrypted link carries none.
  if (response.token && (isDesktopTauri() || signInKept())) {
    setStoredUserToken(response.token)
  }
  return {
    user: response.data,
    token: response.token,
  }
}

/** The computer may be away: signing out here doesn't wait longer for it. */
const SIGN_OUT_MS = 5000

/**
 * Logs out, clearing the session cookie.
 */
export async function logout(): Promise<void> {
  await fetcher('/api/auth/logout', {
    method: 'POST',
    timeout: SIGN_OUT_MS,
  })
}

/**
 * sessionStorage flag set by {@link performLogout} so the login gate shows the
 * account picker instead of instantly auto-signing a sole passwordless account
 * back in. Read + cleared at runtime by the gate's auto-login effect (logout
 * refreshes the auth context rather than reloading the page, so a mount-time
 * read would miss it).
 */
export const LOGGED_OUT_FLAG = 'church-hub:logged-out'

/**
 * Performs a deliberate logout: marks the intent then clears the session cookie
 * via the fetch logout. Callers should then `refresh()` the permissions context
 * (a pure re-read of /api/auth/me) rather than navigating/reloading — top-level
 * navigation to the sidecar origin is unreliable in the packaged desktop
 * webview (app on `tauri.localhost`, API on `localhost`), which is what made
 * the old redirect-based logout do nothing.
 */
export async function performLogout(): Promise<void> {
  try {
    sessionStorage.setItem(LOGGED_OUT_FLAG, '1')
  } catch {
    // sessionStorage unavailable — non-fatal, normal logout still proceeds.
  }
  try {
    await logout()
  } catch {
    // Best-effort: the caller refreshes regardless so the gate re-checks.
  }
  // Drop the persisted desktop token so the next /api/auth/me is unauthenticated
  // and the gate shows the account picker.
  if (isDesktopTauri() || signInKept()) {
    clearStoredUserToken()
  }
  // The phone app sends its stored token with every request: it forgets
  // this account alone (features/phone-accounts) and its computer, starting
  // over on its start screen with the other accounts it keeps.
  if (isMobile()) {
    const current = currentPhoneAccount()
    if (current) signOutPhoneAccount(current)
    forgetComputer()
    window.location.reload()
  }
}

/**
 * Sets or clears a user's login password (super-admin only).
 * Pass null to remove the password.
 */
export async function setUserPassword(
  id: number,
  password: string | null,
): Promise<UserWithPermissions> {
  const response = await fetcher<ApiResponse<UserWithPermissions>>(
    `/api/users/${id}/password`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    },
  )
  return response.data
}

export interface NetworkInterface {
  name: string
  address: string
  family: 'IPv4' | 'IPv6'
}

/**
 * The church network's code as an address of this computer: the code in the
 * fragment, which no browser sends, for its page to use inside the direct link.
 */
export function getDirectCodeUrl(code: string, ip: string): string {
  return `http://${ip}:${getServerPort()}/open-link#${new URLSearchParams({ t: code })}`
}

/**
 * Fetches external network interfaces from the server
 */
export async function getExternalInterfaces(): Promise<NetworkInterface[]> {
  const response = await fetcher<ApiResponse<NetworkInterface[]>>(
    '/api/network/interfaces',
  )
  return response.data
}
