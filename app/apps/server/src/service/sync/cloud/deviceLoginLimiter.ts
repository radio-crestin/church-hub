import { createFailureLimiter } from '../../../utils/createFailureLimiter'

/** Failed device logins one address may make in a minute. */
const limiter = createFailureLimiter(5, 60_000)

/**
 * Seconds before this address may try a device login again, or 0. Phones
 * over WebRTC share the tunnel's one stand-in address, and so its count.
 */
export const deviceLoginRetryAfter = (peer: string) => limiter.retryAfter(peer)

/** Counts a refused device login from this address. */
export const recordDeviceLoginFailure = (peer: string) => limiter.record(peer)
