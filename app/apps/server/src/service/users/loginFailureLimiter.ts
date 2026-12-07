import { createFailureLimiter } from '../../utils/createFailureLimiter'

/**
 * Wrong passwords or pairing codes an account may get from other devices in
 * five minutes. Counted by account, not address: every phone over the
 * WebRTC tunnel shares one stand-in address. This machine is never counted.
 */
const limiter = createFailureLimiter(10, 5 * 60_000)

/** Seconds before this account may try signing in from elsewhere, or 0. */
export const loginRetryAfter = (userId: number) =>
  limiter.retryAfter(String(userId))

/** Counts a refused sign-in to this account from another device. */
export const recordLoginFailure = (userId: number) =>
  limiter.record(String(userId))
