import type { Bindings } from '../types'

/** Who a person signs in with: Google, Apple, or a code sent to their email. */
export type AccountProvider = 'google' | 'apple' | 'email'

/** The providers that sign a person in through a redirect. */
export type SocialProvider = Exclude<AccountProvider, 'email'>

/**
 * A better-auth session, as our routes read it. The account is the
 * verified email: one email is one account, whichever way it signs in.
 */
export interface AccountSession {
  /** Verified by the provider, lowercased. */
  email: string
  provider: AccountProvider
  /** The provider's id of the login: Google's `sub`, `apple:<sub>`, `email:<email>`. */
  subject: string
  /** The account's session generation the session was made in (webSessionGeneration). */
  generation: number
  /** When the person signed in, in ms. */
  createdAt: number
  /** Made for a sign-in that answers the church PC: never renews a ticket (stampSession). */
  pcFlow: boolean
}

/**
 * better-auth on this backend (Node only): its own routes, and what our
 * routes ask of it. Sessions live in an encrypted cookie, never on the
 * server.
 */
export interface Accounts {
  /** better-auth's routes, under /accounts. */
  handle(request: Request): Promise<Response>
  /**
   * The redirect to Google or Apple for a sign-in that ends at
   * `callbackUrl` (`?error=…` added when it fails), with better-auth's
   * state cookie.
   */
  startSocialSignIn(provider: SocialProvider, callbackUrl: string): Promise<Response>
  /** The request's session, not yet checked against its account's generation (readSignedIn). */
  readSession(request: Request): Promise<AccountSession | null>
  /** The Set-Cookie headers that take this browser's session (and sign-in state) away. */
  signOut(request: Request): Promise<Headers>
}

/** Builds Accounts for one public base (the Node runtime's bindings carry it). */
export type AccountsFactory = (env: Bindings, base: string) => Accounts
