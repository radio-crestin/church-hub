import { inObsTurn } from './inObsTurn'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import { ObsRequestError } from '../../../livestream/obs/ObsRequestError'
import { mixingLogger } from '../../logger'
import { obsRequester } from '../obsRequester'

/** Shows again in OBS what Church Hub hid, and only that; one removed from OBS since is let go. */
export function showHidden(): Promise<void> {
  return inObsTurn(async () => {
    const obs = obsRequester()
    for (const item of readObsSound().hidden) {
      const { sceneName, sceneItemId } = item
      try {
        await obs.request('SetSceneItemEnabled', {
          sceneName,
          sceneItemId,
          sceneItemEnabled: true,
        })
      } catch (error) {
        if (!(error instanceof ObsRequestError)) throw error
        mixingLogger.info('OBS sound: a hidden source is no longer in OBS', {
          ...item,
          error: String(error),
        })
      }
    }
    if (readObsSound().hidden.length > 0) upsertObsSound({ hidden: [] })
  })
}
