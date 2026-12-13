import { appleClientSecret } from './appleClientSecret'
import type { AppleSettings } from './appleSettings'

/**
 * Ends the account's Sign in with Apple grant for this app (Apple's
 * `/auth/revoke`, with the refresh token its last sign-in left), as Apple
 * requires when an account is deleted. False when Apple refused: only the
 * status is logged.
 */
export async function revokeAppleGrant(
  settings: AppleSettings,
  refreshToken: string
): Promise<boolean> {
  const response = await fetch(settings.revokeUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: settings.servicesId,
      client_secret: await appleClientSecret(settings, settings.servicesId),
      token: refreshToken,
      token_type_hint: 'refresh_token',
    }),
  }).catch((error: unknown) => {
    console.error('[sync] Apple revoke failed:', error)
    return null
  })
  if (response && !response.ok) console.error(`[sync] Apple revoke refused (${response.status})`)
  return response?.ok ?? false
}
