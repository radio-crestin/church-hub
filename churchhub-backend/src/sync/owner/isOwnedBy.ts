import type { ChurchOwner } from '../state/ChurchState'
import type { OwnerIdentity } from './OwnerIdentity'

/**
 * Whether the church's recorded owner is this account: the same verified
 * email, whichever way it signed in (one email is one account).
 */
export const isOwnedBy = (
  owner: ChurchOwner | null | undefined,
  account: OwnerIdentity
): boolean => !!owner && owner.email.toLowerCase() === account.email
