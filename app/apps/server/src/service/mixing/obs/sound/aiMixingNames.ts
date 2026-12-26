import { aiMixingSources } from './aiMixingSources'
import type { ObsRequester } from '../obsRequester'

/** AI Mixing's sources in OBS and their backups: its plug-in mutes and unmutes them, so they are hidden instead. */
export async function aiMixingNames(
  obs: ObsRequester,
): Promise<ReadonlySet<string>> {
  const sources = await aiMixingSources(obs)
  return new Set(
    sources.flatMap(({ name, backup }) => (backup ? [name, backup] : [name])),
  )
}
