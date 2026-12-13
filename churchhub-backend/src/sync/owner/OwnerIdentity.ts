import type { AccountProvider } from '../../accounts/Accounts'

/**
 * A signed-in account, as a ticket proves it (verified by Google or Apple).
 * Stored church states keep the subject under its first name, `googleSub`
 * (ChurchOwner, DeviceRecord.admin), so every reader of the bucket agrees.
 */
export interface OwnerIdentity {
  /** The account's stable id (accountSubject): Google's `sub` as is, Apple's as `apple:<sub>`. */
  subject: string
  /** Lowercased. */
  email: string
}

/** An account as a sign-in has just proven it: who signed it in too. */
export interface SignedInAccount extends OwnerIdentity {
  provider: AccountProvider
}
