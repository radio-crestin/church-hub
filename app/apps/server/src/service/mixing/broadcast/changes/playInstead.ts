import { MixingConflictError } from '../../console/mixingErrors'
import { mixerTag } from '../../mixers/consoleTag'
import { upsertPlayingMixer } from '../../mixers/virtual/store/upsertPlayingMixer'
import { text } from '../../planText/planText'
import { mixCanRun } from '../cards/mixCanRun'
import { broadcastRun } from '../engine/broadcastRun'
import { endBroadcastRecovery } from '../engine/recoverBroadcast'
import { startBroadcast } from '../engine/startBroadcast'
import { stopBroadcast } from '../engine/stopBroadcast'
import { readBroadcast } from '../store/readBroadcast'
import { upsertBroadcast } from '../store/upsertBroadcast'
import type { BroadcastLive } from '../types'

/** What would leave its listeners in silence is refused, before the mixer they hear stops. */
function refuseSilence(next: string): void {
  const { config } = readBroadcast(next)
  const name = mixerTag('virtual', next)?.name ?? next
  if (config.output.target !== 'none' && config.channels.length === 0) {
    throw new MixingConflictError(
      `"${name}" has no inputs yet: add one first, or its listeners would hear nothing`,
      text('mixer.noInputs', { name }),
    )
  }
  if (!mixCanRun(config)) {
    throw new MixingConflictError(
      `"${name}" reads from the console, and none is connected`,
      text('mixer.needsConsole', { name }),
    )
  }
}

/**
 * Virtual mixer `next` plays from now, with `live`, in place of `playing`. When it can't start, the one before plays
 * on as it did, and the reason is thrown.
 */
export async function playInstead(
  playing: string,
  next: string,
  live: BroadcastLive,
): Promise<void> {
  const before = readBroadcast(playing).live
  const { running } = broadcastRun()
  if (running) refuseSilence(next)
  endBroadcastRecovery()
  await stopBroadcast()
  upsertBroadcast({ live: { ...before, enabled: false } }, playing)
  upsertPlayingMixer(next)
  upsertBroadcast({ live }, next)
  if (!mixCanRun(readBroadcast(next).config)) return
  try {
    await startBroadcast()
  } catch (error) {
    upsertBroadcast({ live: { ...live, enabled: false } }, next)
    upsertPlayingMixer(playing)
    upsertBroadcast({ live: before }, playing)
    if (running) await startBroadcast()
    throw error
  }
}
