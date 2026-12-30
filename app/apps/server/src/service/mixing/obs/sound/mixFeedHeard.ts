import { hearMix } from './hearMix'
import { hideAiMixing } from './hideAiMixing'
import { rememberBefore } from './rememberBefore'
import { whyEmptyMix } from './routes/whyEmptyMix'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import { isSwitchingObs } from './switchingObs'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { obsFeedStatus } from '../../broadcast/output/obsFeedStatus'
import { mixingLogger } from '../../logger'
import { obsRequester } from '../obsRequester'
import { anothersSound } from '../owner/anothersSound'
import { turns } from '../turns'

/** Two at once would both remember how OBS was, the later one with what the first muted. */
const inTurn = turns()

/**
 * OBS started to read the broadcast mix, whoever sent it there (the choice, the mix's Output, an Undo, a Redo): how
 * OBS was is remembered, and the other sounds go out of it, so the stream never carries both. An empty mix silences
 * none: once it gets its first channel.
 */
export const mixFeedHeard = (): Promise<void> =>
  inTurn(async () => {
    if (!obsConnection.isConnected() || whyEmptyMix()) return
    // OBS reads it also outside its scenes, where nobody hears it: once it is in them, this is asked again.
    if (!obsFeedStatus()) return
    try {
      if (await anothersSound(obsRequester())) return
      const switched = readObsSound().source !== 'church-hub'
      // Only as it is switched to: later, what the person unmutes in OBS stays so. A switch under way mutes them
      // itself; once more, after it, would mute what "put OBS back" gave back.
      const mutes = switched && !isSwitchingObs()
      if (mutes) await rememberBefore(obsRequester())
      if (switched) upsertObsSound({ source: 'church-hub' })
      await hideAiMixing()
      if (mutes) await hearMix()
    } catch (error) {
      mixingLogger.error('OBS sound: the other sounds could not be hidden', {
        error: String(error),
      })
    }
  })
