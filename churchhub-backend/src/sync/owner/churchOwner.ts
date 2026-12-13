import type { ChurchOwner } from '../state/ChurchState'
import type { OwnerIdentity } from './OwnerIdentity'

/** The owner a church state records for an account, claimed at `claimedAt` (unix seconds). */
export const churchOwner = (account: OwnerIdentity, claimedAt: number): ChurchOwner => ({
  googleSub: account.subject,
  email: account.email,
  claimedAt,
})
