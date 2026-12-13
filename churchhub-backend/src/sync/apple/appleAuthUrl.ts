import type { AppleSettings } from './appleSettings'

/**
 * Apple's authorization page for the web flow: the email only (the
 * account's verified email, a Hide My Email address if the person picks
 * one; never the name), answered by a form post to the callback, as Apple
 * requires once a scope is asked for. The nonce comes back inside the
 * identity token.
 */
export function appleAuthUrl(settings: AppleSettings, state: string, nonce: string): string {
  const url = new URL(settings.authUrl)
  url.searchParams.set('client_id', settings.servicesId)
  url.searchParams.set('redirect_uri', settings.redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('response_mode', 'form_post')
  url.searchParams.set('scope', 'email')
  url.searchParams.set('state', state)
  url.searchParams.set('nonce', nonce)
  return url.toString()
}
