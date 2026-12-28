import { readBroughtOver } from './broughtOver'
import { COPY_REASON, copyAiMixing } from './copyAiMixing'
import { mixingLogger } from '../../logger'
import { VIRTUAL_MIXER_ID } from '../../mixers/types'
import { isVirtualMixer } from '../../mixers/virtual/isVirtualMixer'
import { onMixingEvent } from '../../mixingEvents'
import { systemWriter } from '../../recordings/recorder/systemWriter'
import { hasOwnInput } from '../cards/hasOwnInput'
import { readBroadcast } from '../store/readBroadcast'

/**
 * Copies AI Mixing's virtual mixer by itself, once, on the computer it is set up on: into the ready-made one, unless
 * someone gave that a sound input of this computer, so set it up here.
 */
async function bringAiMixing(): Promise<void> {
  if (!isVirtualMixer(VIRTUAL_MIXER_ID) || readBroughtOver()) return
  if (hasOwnInput(readBroadcast(VIRTUAL_MIXER_ID).config)) return
  const why = await copyAiMixing(systemWriter(COPY_REASON), VIRTUAL_MIXER_ID)
  // Most churches never had it: nothing to say there.
  if (why && why.key !== 'aiMixing.cannot.notFound') {
    mixingLogger.info("AI Mixing's virtual mixer isn't brought over now", {
      why: why.key,
    })
  }
}

/** Runs it as the console connects, at start-up too: what kept it from coming then (a live service) is tried again. */
export function bringAiMixingOnConnect(): void {
  let bringing = false
  onMixingEvent((event) => {
    if (event.type !== 'status' || event.status.state !== 'connected') return
    if (bringing) return
    bringing = true
    bringAiMixing()
      .catch((error) =>
        mixingLogger.warn(
          "AI Mixing's virtual mixer could not be brought over",
          { error: String(error) },
        ),
      )
      .finally(() => {
        bringing = false
      })
  })
}
