import { aiMixingSources } from './aiMixingSources'
import { shownItems } from './shownItems'
import type { ObsRequester } from '../obsRequester'

/**
 * Whether OBS plays the room's sound by itself through a source of AI Mixing's (the older virtual mixer), shown in
 * one of its scenes. Church Hub never sets it: it stays until another sound is chosen, and "put OBS back" shows it
 * again.
 */
export async function ownSource(obs: ObsRequester): Promise<boolean> {
  const names = new Set((await aiMixingSources(obs)).map(({ name }) => name))
  return names.size > 0 && (await shownItems(obs, names)).length > 0
}
