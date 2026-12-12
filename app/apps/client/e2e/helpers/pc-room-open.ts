import type { APIRequestContext } from '@playwright/test'

/**
 * Whether the relay says the PC's room is open and the PC still there
 * (`/signal/:room/check`), for the room and relay the PC (`request`'s
 * server) announces on.
 */
export async function pcRoomOpen(request: APIRequestContext): Promise<boolean> {
  const { secret, relay } = (
    await (await request.get('/api/remote-access')).json()
  ).data as { secret: string; relay: string }
  const check = await fetch(`${relay}/signal/${secret}/check`)
  return ((await check.json()) as { active: boolean }).active
}
