import { hideAiMixing } from './hideAiMixing'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { mixingLogger } from '../../logger'

/**
 * OBS started to read the broadcast mix, whoever sent it there (the choice, the mix's Output, a Redo): AI Mixing's
 * sound goes out of OBS, so the stream never carries both.
 */
export async function mixFeedHeard(): Promise<void> {
  if (!obsConnection.isConnected()) return
  try {
    if (readObsSound().source !== 'church-hub') {
      upsertObsSound({ source: 'church-hub' })
    }
    await hideAiMixing()
  } catch (error) {
    mixingLogger.error("OBS sound: AI Mixing's source could not be hidden", {
      error: String(error),
    })
  }
}
