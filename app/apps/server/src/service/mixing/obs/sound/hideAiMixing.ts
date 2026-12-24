import { aiMixingSources } from './aiMixingSources'
import { inObsTurn } from './inObsTurn'
import { shownItems } from './shownItems'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import { obsRequester } from '../obsRequester'

/**
 * Hides AI Mixing's source and its backup in every OBS scene, and remembers which were shown. Hidden, not muted: AI
 * Mixing's plug-in unmutes its source when its app comes back, and the backup when its app stops, and both would
 * play over the other sound. A hidden source is never heard.
 */
export function hideAiMixing(): Promise<void> {
  return inObsTurn(async () => {
    const obs = obsRequester()
    const sources = await aiMixingSources(obs)
    const names = new Set(
      sources.flatMap(({ name, backup }) => (backup ? [name, backup] : [name])),
    )
    if (names.size === 0) return
    for (const item of await shownItems(obs, names)) {
      // Remembered first: one hidden and then forgotten would stay silent for good.
      upsertObsSound({ hidden: [...readObsSound().hidden, item] })
      const { sceneName, sceneItemId } = item
      await obs.request('SetSceneItemEnabled', {
        sceneName,
        sceneItemId,
        sceneItemEnabled: false,
      })
    }
  })
}
