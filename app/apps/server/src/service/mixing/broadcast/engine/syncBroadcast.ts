import { broadcastRun, broadcastRuns } from './broadcastRun'
import { callBroadcast } from './callBroadcast'
import { checkedSetup } from './checkedSetup'
import { startBroadcast } from './startBroadcast'
import { stopBroadcast } from './stopBroadcast'
import { engineConfig } from '../cards/engineConfig'
import { mixCards } from '../cards/mixCards'
import { upsertBroadcast } from '../store/upsertBroadcast'
import type { BroadcastConfig } from '../types'

/** The deferred rebuild of a structural change answers within this. */
const APPLY_TIMEOUT_MS = 35_000

/**
 * A new setup for the mix that plays: the running one takes it (values at
 * once, smoothed; a new graph, with the cards it needs, built aside and
 * swapped in between two blocks), then it is saved. One that needs another
 * card to pace it (the console's, now that there is one) starts again on it.
 * Not saved when the engine refuses it (a MixingInputError with its reason).
 */
export async function syncBroadcast(config: BroadcastConfig): Promise<void> {
  const run = broadcastRun()
  if (!run.running) {
    upsertBroadcast({ config })
    return
  }
  const cards = await mixCards(config, run)
  const engine = engineConfig(config, cards)
  if (cards.master.deviceId !== run.deviceId) {
    await checkedSetup(() => callBroadcast('validate', { config: engine }))
    upsertBroadcast({ config })
    await stopBroadcast()
    await startBroadcast()
    return
  }
  await checkedSetup(() =>
    callBroadcast(
      'apply',
      { config: engine, cards: cards.others },
      APPLY_TIMEOUT_MS,
    ),
  )
  broadcastRuns({
    deviceId: run.deviceId,
    consoleDeviceId: cards.consoleDeviceId,
  })
  upsertBroadcast({ config })
}
