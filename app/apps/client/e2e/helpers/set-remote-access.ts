import { type APIRequestContext, expect } from '@playwright/test'

/**
 * Turns "Access from anywhere" on or off on `request`'s server, and answers
 * the computer's room and relay. A test that counts on it being off says so
 * with this: specs share a server, and opening Settings › Phones or making
 * an invite turns it on for the ones after.
 */
export async function setRemoteAccess(
  request: APIRequestContext,
  enabled: boolean,
): Promise<{ secret: string; relay: string }> {
  const response = await request.put('/api/remote-access', {
    data: { enabled },
  })
  expect(response.ok()).toBe(true)
  return (await response.json()).data
}
