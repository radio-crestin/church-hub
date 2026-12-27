import { showHidden } from './showHidden'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import { unmute } from './unmute'

/**
 * The broadcast mix no longer goes to OBS (an Undo, its Output, the mix switched off): the one sound OBS had before
 * is heard again first, so the stream isn't left silent. After a switch another sound is chosen already: nothing to do.
 */
export async function mixLeavesObs(): Promise<void> {
  const { source, hidden, muted } = readObsSound()
  if (source !== 'church-hub') return
  if (hidden.length > 0) {
    await showHidden()
    // OBS's own sound again: none that Church Hub sets.
    upsertObsSound({ source: null })
    return
  }
  const hadMixer = muted.some((input) => input.for === source && input.mixer)
  await unmute((input) => input.for === source && (input.mixer || !hadMixer))
  upsertObsSound({ source: hadMixer ? 'mixer' : null })
}
