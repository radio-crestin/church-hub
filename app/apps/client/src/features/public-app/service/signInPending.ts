import type { SignInStart } from './webSignIn'

const PENDING_KEY = 'church-hub-web-sign-in'

/** A deletion this sign-in confirms (startAccountDeletion). */
export interface PendingDeletion {
  /** The account being deleted, to name when another one confirms. */
  email: string
  /** The page it was started from: back there when it fails. */
  returnTo: string
  /** The churches this browser opened with the account: forgotten once it is deleted. */
  churchIds: string[]
}

/** What this browser started a sign-in for, kept for the provider's answer. */
export interface PendingSignIn extends SignInStart {
  nonce: string
  deletion?: PendingDeletion
}

export function savePendingSignIn(pending: PendingSignIn): void {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending))
}

/** The sign-in this browser started, taken (it answers once); null for none. */
export function takePendingSignIn(): PendingSignIn | null {
  const pending = JSON.parse(
    sessionStorage.getItem(PENDING_KEY) ?? 'null',
  ) as PendingSignIn | null
  sessionStorage.removeItem(PENDING_KEY)
  return pending
}
