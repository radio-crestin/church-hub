import { isMobile, isWebApp } from '~/config'
import type { CurrentUser } from '~/features/users/types'
import {
  getStoredUserToken,
  onUserTokenStored,
  SIGNED_IN_USER_STORAGE_KEY,
} from '~/service/api-url/userToken'

interface Remembered {
  /** The end of the sign-in it is of: another one is another user's. */
  signIn: string
  user: CurrentUser
}

const signInOf = (token: string) => token.slice(-12)

/** The user signed in here last; null when it was with another sign-in. */
export function recallUser(): CurrentUser | null {
  const token = getStoredUserToken()
  if (!token) return null
  try {
    const kept = JSON.parse(
      localStorage.getItem(SIGNED_IN_USER_STORAGE_KEY) ?? 'null',
    ) as Remembered | null
    return kept?.signIn === signInOf(token) ? kept.user : null
  } catch {
    return null
  }
}

/** Keeps who is signed in, on a device that reaches its computer from away. */
export function rememberUser(user: CurrentUser | null): void {
  const token = getStoredUserToken()
  if (user && token && (isMobile() || isWebApp)) {
    const kept: Remembered = { signIn: signInOf(token), user }
    localStorage.setItem(SIGNED_IN_USER_STORAGE_KEY, JSON.stringify(kept))
  } else localStorage.removeItem(SIGNED_IN_USER_STORAGE_KEY)
}

// Signed out: who it was goes too.
onUserTokenStored((token) => {
  if (!token) localStorage.removeItem(SIGNED_IN_USER_STORAGE_KEY)
})
