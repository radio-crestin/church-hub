import { relayFetch } from './relayFetch'

/**
 * Whether the host announced `room` on the relay (opened it and is still
 * there), from the relay's `/signal/:room/check`; null when the relay
 * couldn't say (down, or an answer it doesn't give).
 */
export async function roomAnnounced(
  relay: string,
  room: string,
): Promise<boolean | null> {
  try {
    const response = await relayFetch(`${relay}/signal/${room}/check`)
    if (!response.ok) return null
    const { active } = (await response.json()) as { active?: unknown }
    return typeof active === 'boolean' ? active : null
  } catch {
    return null
  }
}
