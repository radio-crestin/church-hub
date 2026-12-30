import type { APIRequestContext } from '@playwright/test'

/**
 * Whose account a pairing code or a sign-in link signs a device in to, asked
 * as the device asks before it signs in. The code's own kind goes by the
 * relay: the hub's page while it is reached, else the church network's.
 */
export async function whoseCode(
  request: APIRequestContext,
  url: string | null,
): Promise<string | null> {
  const token = new URLSearchParams(new URL(url ?? '').hash.slice(1)).get('t')
  const answer = await request.post('/api/auth/link-sign-in', {
    data: { token },
  })
  return (await answer.json()).data?.name ?? null
}
