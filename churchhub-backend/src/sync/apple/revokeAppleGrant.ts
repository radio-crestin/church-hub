import { appleClientSecret } from './appleClientSecret'
import type { AppleSettings } from './appleSettings'
import type { AppleTokens } from './exchangeAppleCode'

/**
 * Ends the account's Sign in with Apple grant for this app (Apple's
 * `/auth/revoke`, with the refresh token a fresh code gave, else its
 * access token), as Apple requires when an account is deleted. False when
 * Apple refused: only the status is logged.
 */
export async function revokeAppleGrant(
  settings: AppleSettings,
  tokens: AppleTokens,
  clientId: string
): Promise<boolean> {
  const [token, hint] = tokens.refresh_token
    ? [tokens.refresh_token, 'refresh_token']
    : [tokens.access_token, 'access_token']
  if (!token) return false
  const response = await fetch(settings.revokeUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: await appleClientSecret(settings, clientId),
      token,
      token_type_hint: hint,
    }),
  }).catch((error: unknown) => {
    console.error('[sync] Apple revoke failed:', error)
    return null
  })
  if (response && !response.ok) console.error(`[sync] Apple revoke refused (${response.status})`)
  return response?.ok ?? false
}
