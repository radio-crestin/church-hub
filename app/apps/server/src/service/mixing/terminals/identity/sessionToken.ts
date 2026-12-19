import { sessionIdentities } from './sessionIdentities'

/** A running session's own token, for its agent's launch plan; throws for a session that has none. */
export function sessionToken(terminalId: string): string {
  const identity = sessionIdentities.get(terminalId)
  if (!identity) throw new Error(`Session ${terminalId} has no identity`)
  return identity.token
}
