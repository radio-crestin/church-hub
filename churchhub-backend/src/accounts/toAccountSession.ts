import type { AccountProvider, AccountSession } from './Accounts'

/** better-auth's session and user, as getSession returns them with our stamp. */
interface StampedSession {
  session: {
    createdAt: Date | string
    provider?: unknown
    subject?: unknown
    generation?: unknown
  }
  user: { email: string; emailVerified: boolean }
}

const PROVIDERS = new Set<unknown>(['google', 'apple', 'email'])

/** The session our routes read; null for one without our stamp or a verified email. */
export function toAccountSession(found: StampedSession | null): AccountSession | null {
  if (!found?.user.emailVerified) return null
  const { provider, subject, generation, createdAt } = found.session
  if (!PROVIDERS.has(provider) || typeof subject !== 'string' || typeof generation !== 'number') {
    return null
  }
  return {
    email: found.user.email.toLowerCase(),
    provider: provider as AccountProvider,
    subject,
    generation,
    createdAt: new Date(createdAt).getTime(),
  }
}
