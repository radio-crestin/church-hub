/** Who verified an account. */
export type SignInProvider = 'google' | 'apple'

const APPLE_PREFIX = 'apple:'

/**
 * An Apple account's subject: its `sub` under a prefix no Google `sub` (a
 * number) has. Google's stays bare, so every owner, session and backup
 * account made before Apple keeps its subject.
 */
export const appleSubject = (sub: string): string => `${APPLE_PREFIX}${sub}`

/** Apple's own `sub` of an Apple subject. */
export const appleSubOf = (subject: string): string => subject.slice(APPLE_PREFIX.length)

export const providerOf = (subject: string): SignInProvider =>
  subject.startsWith(APPLE_PREFIX) ? 'apple' : 'google'
