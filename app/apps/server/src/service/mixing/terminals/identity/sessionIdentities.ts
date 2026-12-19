/**
 * A Church Hub session's own MCP identity: the token its agent connects
 * with (never the shared agent token), and whether it is proposals-only,
 * which proposes and never writes to a mixer. In memory only: a session
 * ends with Church Hub, and its token with it.
 */
export interface SessionIdentity {
  token: string
  review: boolean
}

/** The identities of the sessions running now, by terminal id. */
export const sessionIdentities = new Map<string, SessionIdentity>()
