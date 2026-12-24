import { broadcastRun } from '../engine/broadcastRun'
import { callBroadcast } from '../engine/callBroadcast'
import { changeCard } from '../engine/changeCard'
import { checkedSetup } from '../engine/checkedSetup'
import { endBroadcastRecovery } from '../engine/recoverBroadcast'
import { startBroadcast } from '../engine/startBroadcast'
import { stopBroadcast } from '../engine/stopBroadcast'
import { syncBroadcast } from '../engine/syncBroadcast'
import { isConsoleConnected } from '../follow/isConsoleConnected'
import { syncObsFeeds } from '../output/obsFeedInputs'
import { swapObsFeeds } from '../output/swapObsFeeds'
import { syncRelayFeed } from '../output/syncRelayFeed'
import { withFeedPorts } from '../output/withFeedPorts'
import { readBroadcast } from '../store/readBroadcast'
import { upsertBroadcast } from '../store/upsertBroadcast'
import type { BroadcastLive, BroadcastState } from '../types'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Switched on: it starts now when a console is there (else when one connects); one that can't start stays off. */
async function enable(live: BroadcastLive): Promise<void> {
  endBroadcastRecovery()
  if (!isConsoleConnected()) return
  await startBroadcast().catch((error: unknown) => {
    upsertBroadcast({ live: { ...live, enabled: false } })
    throw error
  })
}

/** The live state on the engine: started or stopped, the profile chosen by hand, the leg on air. */
async function applyLive(
  before: BroadcastLive,
  live: BroadcastLive,
): Promise<void> {
  if (before.enabled !== live.enabled) {
    if (live.enabled) return enable(live)
    endBroadcastRecovery()
    return stopBroadcast()
  }
  if (!broadcastRun().running) return
  if (before.manualProfile !== live.manualProfile) {
    await callBroadcast('profile', { profile: live.manualProfile })
  }
  if (before.onAir !== live.onAir) {
    await callBroadcast('onAir', { onAir: live.onAir })
    if (readBroadcast().config.output.target === 'obs') {
      await swapObsFeeds(live.onAir === 'backup', 'chosen by hand')
    }
  }
}

/**
 * Makes the broadcast mix what `after` says, from `before`: a new setup is checked by the engine's own rules, taken
 * by the running mix and saved (an output that goes somewhere gets its ports); then its sound card; then the live
 * state: on or off, the profile chosen by hand, the leg on air; then OBS's feeds when the output or the switch
 * changed. Throws what the engine refused, with nothing of it saved.
 */
export async function commitBroadcast(
  before: BroadcastState,
  after: BroadcastState,
): Promise<void> {
  if (!same(before.config, after.config)) {
    const config = await withFeedPorts(after.config)
    if (!broadcastRun().running) {
      await checkedSetup(() => callBroadcast('validate', { config }))
    }
    await syncBroadcast(config)
  }
  if (!same(before.card, after.card)) await changeCard(before.card, after.card)
  const { live } = after
  if (!same(before.live, live)) {
    upsertBroadcast({ live })
    await applyLive(before.live, live)
  }
  if (
    before.live.enabled !== live.enabled ||
    !same(before.config.output, after.config.output)
  ) {
    await syncObsFeeds()
    syncRelayFeed()
  }
}
