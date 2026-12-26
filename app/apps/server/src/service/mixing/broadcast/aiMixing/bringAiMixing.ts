import { readBroughtOver, upsertBroughtOver } from './broughtOver'
import { broughtOverChanges } from './broughtOverChanges'
import { findAiMixingSetup } from './files/findAiMixingSetup'
import { mixingLogger } from '../../logger'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { onMixingEvent } from '../../mixingEvents'
import { systemWriter } from '../../recordings/recorder/systemWriter'
import { getActiveConsole } from '../../tools/getActiveConsole'
import { applyBroadcastTracked } from '../changes/applyBroadcastTracked'
import { isConsoleConnected } from '../follow/isConsoleConnected'
import { readBroadcast } from '../store/readBroadcast'

/** The reason its changes are logged with: Changes shows "Copied from AI Mixing". */
const REASON = 'import:ai-mixing'

/** Church Hub's own mix goes out already, or a service is live: nothing takes its setup's place. */
const inUse = () =>
  serviceLiveNow() || readBroadcast().config.output.target !== 'none'

/**
 * Brings AI Mixing's virtual mixer over, once, on the computer it is set up on: its whole setup and its sound card
 * settings take the place of the broadcast mix's here, as one change that one undo takes back. AI Mixing's files are
 * only read, and what OBS and the stream play stays as it is.
 */
async function bringAiMixing(): Promise<void> {
  const { console: active } = getActiveConsole()
  // The sound card settings are kept per console, and the practice mixer has a card of its own.
  if (!active || active.kind === 'practice' || !isConsoleConnected()) return
  if (readBroughtOver()) return
  const setup = findAiMixingSetup()
  if (!setup || setup.mix.channels.length === 0) return
  if (inUse()) {
    mixingLogger.info("AI Mixing's virtual mixer isn't brought over now", {
      live: serviceLiveNow(),
    })
    return
  }
  const { changes, left } = await broughtOverChanges(setup, active.id)
  // Asked again: checking the setup took a moment, and a service may have started in it.
  if (inUse()) return
  const { groupId } = await applyBroadcastTracked({
    ...systemWriter(REASON),
    changes,
  })
  upsertBroughtOver({ at: Date.now(), groupId, left })
  mixingLogger.info("AI Mixing's virtual mixer was brought over", {
    folder: setup.folder,
    changes: changes.length,
    left: left.map((l) => l.key),
  })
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
