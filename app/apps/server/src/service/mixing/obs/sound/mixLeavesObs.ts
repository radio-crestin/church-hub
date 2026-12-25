import { showHidden } from './showHidden'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'

/**
 * The broadcast mix no longer goes to OBS (an Undo, its Output, the mix switched off): the sound OBS had before is
 * shown again first, so the stream isn't left silent. After a switch another sound is chosen already: nothing to do.
 */
export async function mixLeavesObs(): Promise<void> {
  const { source, hidden } = readObsSound()
  if (source !== 'church-hub') return
  await showHidden()
  upsertObsSound({ source: hidden.length > 0 ? 'ai-mixing' : null })
}
