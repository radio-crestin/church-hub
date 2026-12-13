import { APIError, type GenericEndpointContext } from 'better-auth'
import type { AccountProvider } from './Accounts'

/**
 * Who signed the person in, from the better-auth route making the
 * session: a provider's callback (`/callback/:id`), an identity token
 * (`/sign-in/social`), or an email code.
 */
export function signInProviderOf(ctx: GenericEndpointContext | null): AccountProvider {
  if (ctx?.path === '/sign-in/email-otp') return 'email'
  const id = ctx?.params?.id ?? (ctx?.body as { provider?: unknown } | undefined)?.provider
  if (id === 'google' || id === 'apple') return id
  throw new APIError('FORBIDDEN', { code: 'unsupported_sign_in', message: 'Unsupported sign-in' })
}
