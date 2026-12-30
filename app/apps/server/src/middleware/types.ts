import type { ScreenLink } from '../service/screen-links'
import type { Permission } from '../service/users'

/**
 * Authentication type
 */
export type AuthType = 'app' | 'user'

/**
 * Request context after authentication
 */
export interface RequestContext {
  authType: AuthType
  userId?: number
  permissions?: Permission[]
  /**
   * Its sign-in may be someone else's by now: it was used before the network
   * was encrypted, or lives on the direct link's open page. It never opens a
   * terminal from another device (reachesTerminals).
   */
  openSignIn?: true
  /** Signed in with a screen link (T-214): the link. */
  screenLink?: ScreenLink
  /** An AI agent on this computer, with the Mixing agent token (CH-281) or a session's own. */
  agent?: true
  /** The Church Hub session whose own token the agent used (its terminal id). */
  agentSession?: string
}

/**
 * Result of authentication middleware
 */
export interface AuthResult {
  response: Response | null
  context: RequestContext | null
}
