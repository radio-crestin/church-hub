import { playInstead } from './playInstead'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'
import { mixCanRun } from '../cards/mixCanRun'
import { broadcastRun } from '../engine/broadcastRun'
import { callBroadcast } from '../engine/callBroadcast'
import { changeCard } from '../engine/changeCard'
import { checkSetup } from '../engine/checkSetup'
import { endBroadcastRecovery } from '../engine/recoverBroadcast'
import { startBroadcast } from '../engine/startBroadcast'
import { stopBroadcast } from '../engine/stopBroadcast'
import { syncBroadcast } from '../engine/syncBroadcast'
import { syncObsFeeds } from '../output/obsFeedInputs'
import { syncRelayFeed } from '../output/syncRelayFeed'
import { withFeedPort } from '../output/withFeedPort'
import { readBroadcast } from '../store/readBroadcast'
import { upsertBroadcast } from '../store/upsertBroadcast'
import type { BroadcastConfig, BroadcastLive, BroadcastState } from '../types'

/** What a virtual mixer's mix was, and what it is to be. */
export interface BroadcastCommit {
  mixerId: string
  before: BroadcastState
  after: BroadcastState
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Switched on: it starts now when it has something to run on (else as the console connects); one that can't start stays off. */
async function enable(live: BroadcastLive): Promise<void> {
  endBroadcastRecovery()
  if (!mixCanRun(readBroadcast().config)) return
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
  }
}

/** Saves a setup the engine takes: the running mix plays it at once. */
async function saveSetup(
  mixerId: string,
  config: BroadcastConfig,
): Promise<void> {
  const wired = await withFeedPort(config)
  if (mixerId === playingMixerId() && broadcastRun().running) {
    return syncBroadcast(wired)
  }
  await checkSetup(wired)
  upsertBroadcast({ config: wired }, mixerId)
}

const isEmpty = ({ config }: BroadcastState) => config.channels.length === 0

/** Where the sound that is heard goes, or whether there is any, changes with this. */
const changesOutput = ({ mixerId, before, after }: BroadcastCommit) =>
  before.live.enabled !== after.live.enabled ||
  (mixerId === playingMixerId() &&
    (isEmpty(before) !== isEmpty(after) ||
      !same(before.config.output, after.config.output)))

/**
 * Makes virtual mixers what `after` says, from `before`: a new setup is checked by the engine's own rules, taken by
 * the running mix and saved (an output that goes somewhere gets its port); then its sound card; then the live state:
 * on or off (another mixer switched on plays instead), the profile chosen by hand, the leg on air; then OBS's feed
 * when the output or the switch changed. Throws what the engine refused, with nothing of it saved.
 */
export async function commitBroadcast(
  commits: BroadcastCommit[],
): Promise<void> {
  for (const { mixerId, before, after } of commits) {
    if (!same(before.config, after.config)) {
      await saveSetup(mixerId, after.config)
    }
    if (!same(before.card, after.card)) {
      await changeCard(before.card, after.card)
    }
  }
  const playing = playingMixerId()
  const next = commits.find(
    ({ mixerId, after }) => after.live.enabled && mixerId !== playing,
  )
  if (next) await playInstead(playing, next.mixerId, next.after.live)
  for (const commit of commits) {
    const { mixerId, before, after } = commit
    if (commit === next || same(before.live, after.live)) continue
    upsertBroadcast({ live: after.live }, mixerId)
    if (mixerId === playingMixerId()) await applyLive(before.live, after.live)
  }
  if (commits.some(changesOutput)) {
    await syncObsFeeds()
    syncRelayFeed()
  }
}
