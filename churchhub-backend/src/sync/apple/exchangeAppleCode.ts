import { appleClientSecret } from './appleClientSecret'
import type { AppleSettings } from './appleSettings'

/** What Apple's token endpoint answers for an authorization code. */
export interface AppleTokens {
  id_token: string
  refresh_token?: string
  access_token?: string
}

/**
 * Swaps an authorization code (five minutes, single use) for Apple's tokens
 * at its token endpoint, as `clientId`. Null when Apple refuses: only the
 * error code is logged, never what Apple answered.
 */
export async function exchangeAppleCode(
  settings: AppleSettings,
  code: string,
  clientId: string,
  redirectUri: string | null
): Promise<AppleTokens | null> {
  const response = await fetch(settings.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: await appleClientSecret(settings, clientId),
      code,
      grant_type: 'authorization_code',
      ...(redirectUri && { redirect_uri: redirectUri }),
    }),
  })
  const answer = (await response.json().catch(() => null)) as
    | (Partial<AppleTokens> & { error?: string })
    | null
  if (!response.ok || !answer?.id_token) {
    console.error(`[sync] Apple sign-in: token exchange refused (${answer?.error ?? response.status})`)
    return null
  }
  return answer as AppleTokens
}
