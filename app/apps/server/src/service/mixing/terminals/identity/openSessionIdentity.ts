import { type SessionIdentity, sessionIdentities } from './sessionIdentities'

/** A session token: `chs_` and 24 random bytes, base64url. */
const newSessionToken = () =>
  `chs_${Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url')}`

/** Gives a new session its own token; `review`: proposals-only, the person approving each change. */
export function openSessionIdentity(
  terminalId: string,
  review: boolean,
): SessionIdentity {
  const identity = { token: newSessionToken(), review }
  sessionIdentities.set(terminalId, identity)
  return identity
}
