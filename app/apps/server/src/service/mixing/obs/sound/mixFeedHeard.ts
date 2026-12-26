import { hearMix } from './hearMix'
import { hideAiMixing } from './hideAiMixing'
import { rememberBefore } from './rememberBefore'
import { whyEmptyMix } from './routes/whyEmptyMix'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import { isSwitchingObs } from './switchingObs'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { mixingLogger } from '../../logger'
import { obsRequester } from '../obsRequester'

/**
 * OBS started to read the broadcast mix, whoever sent it there (the choice, the mix's Output, a Redo): the other
 * sounds go out of OBS, so the stream never carries both. An empty mix silences none: once it gets its first channel.
 */
export async function mixFeedHeard(): Promise<void> {
  if (!obsConnection.isConnected() || whyEmptyMix()) return
  try {
    const { source, before } = readObsSound()
    const switched = source !== 'church-hub'
    // Only as it is switched to, and in an OBS whose sound the person let Church Hub set: later, what they unmute in
    // OBS stays so. A switch under way mutes them itself; once more, after it, would mute what "put OBS back" gave back.
    const mutes = switched && before !== null && !isSwitchingObs()
    if (switched) upsertObsSound({ source: 'church-hub' })
    await hideAiMixing()
    if (mutes) {
      await rememberBefore(obsRequester())
      await hearMix()
    }
  } catch (error) {
    mixingLogger.error('OBS sound: the other sounds could not be hidden', {
      error: String(error),
    })
  }
}
