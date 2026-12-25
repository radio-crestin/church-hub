import { randomUUID } from 'node:crypto'

import { waitForMixFeed } from './waitForMixFeed'
import { applyBroadcastTracked } from '../../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../../broadcast/changes/broadcastTarget'
import type { BroadcastWriter } from '../../../broadcast/changes/types'
import { isConsoleConnected } from '../../../broadcast/follow/isConsoleConnected'
import { feedsGone } from '../../../broadcast/output/feedStates'
import { readBroadcast } from '../../../broadcast/store/readBroadcast'
import type { OutputTarget } from '../../../broadcast/types'
import { MixingConflictError } from '../../../console/mixingErrors'
import { mixingLogger } from '../../../logger'
import { text } from '../../../planText/planText'
import type { ObsSoundRoute } from '../types'

/** How long OBS gets to start reading the feed: it tries again every second. */
const HEARD_WITHIN_MS = 15_000

/** The mix on or off, and where it goes, each written only where it differs, as one undoable group. */
function mixWriter(writer: BroadcastWriter) {
  const groupId = randomUUID()
  const write = (param: string, value: string | boolean) =>
    applyBroadcastTracked({
      ...writer,
      groupId,
      changes: [{ target: broadcastTarget(), param, value }],
    })
  return {
    enable: async (enabled: boolean) => {
      if (readBroadcast().live.enabled !== enabled) {
        await write('enabled', enabled)
      }
    },
    sendTo: async (target: OutputTarget) => {
      const { output } = readBroadcast().config
      if (output.target === target) return
      await write('output', JSON.stringify({ ...output, target }))
    },
  }
}

function refuseWhereItCannotRun(): void {
  if (readBroadcast().config.channels.length === 0) {
    throw new MixingConflictError(
      'The broadcast mix has no channels yet: OBS would play silence.',
      text('obsSound.emptyMix'),
    )
  }
  if (!isConsoleConnected()) {
    throw new MixingConflictError(
      'No mixer is connected: the broadcast mix has no sound to send.',
      text('obsSound.noMixer'),
    )
  }
}

/** Church Hub's broadcast mix: started, sent to OBS, and heard there; or taken out of OBS and stopped. */
export const churchHubRoute: ObsSoundRoute = {
  start: async (writer) => {
    refuseWhereItCannotRun()
    const { config, live } = readBroadcast()
    const mix = mixWriter(writer)
    try {
      await mix.enable(true)
      if (config.output.target !== 'obs') feedsGone()
      await mix.sendTo('obs')
      if (await waitForMixFeed(HEARD_WITHIN_MS)) return
      throw new Error(`OBS did not read it within ${HEARD_WITHIN_MS / 1000} s`)
    } catch (error) {
      mixingLogger.warn("OBS sound: Church Hub's mix could not take over", {
        error: String(error),
      })
      await mix.sendTo(config.output.target)
      await mix.enable(live.enabled)
      throw new MixingConflictError(
        `Church Hub's mix could not take over in OBS, which keeps the sound it had: ${String(error)}`,
        text('obsSound.notHeard'),
      )
    }
  },
  stop: async (writer) => {
    if (readBroadcast().config.output.target !== 'obs') return
    const mix = mixWriter(writer)
    await mix.sendTo('none')
    await mix.enable(false)
  },
}
