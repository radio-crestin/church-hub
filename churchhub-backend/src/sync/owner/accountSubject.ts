import type { AccountProvider } from '../../accounts/Accounts'

const APPLE_PREFIX = 'apple:'
const EMAIL_PREFIX = 'email:'

/**
 * An Apple login's subject: its `sub` under a prefix no Google `sub` (a
 * number) has. Google's stays bare, so every owner, session and backup
 * account made before Apple keeps its subject.
 */
export const appleSubject = (sub: string): string => `${APPLE_PREFIX}${sub}`

/** Apple's own `sub` of an Apple subject. */
export const appleSubOf = (subject: string): string => subject.slice(APPLE_PREFIX.length)

/** An email code login's subject: the (lowercased) email it proved. */
export const emailSubject = (email: string): string => `${EMAIL_PREFIX}${email}`

/** Who signs a subject in. */
export const providerOf = (subject: string): AccountProvider =>
  subject.startsWith(APPLE_PREFIX)
    ? 'apple'
    : subject.startsWith(EMAIL_PREFIX)
      ? 'email'
      : 'google'
