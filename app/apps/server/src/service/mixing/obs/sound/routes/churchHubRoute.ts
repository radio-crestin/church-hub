import { randomUUID } from 'node:crypto'

import { mixPlace, placeMixes } from './mixInObs'
import { waitForMixFeed } from './waitForMixFeed'
import { whyNotMix } from './whyNotMix'
import type { BroadcastWriter } from '../../../broadcast/changes/types'
import { feedsGone } from '../../../broadcast/output/feedStates'
import { MixingConflictError } from '../../../console/mixingErrors'
import { mixingLogger } from '../../../logger'
import { playingMixerId } from '../../../mixers/virtual/playingMixerId'
import { text } from '../../../planText/planText'
import { hearMix } from '../hearMix'
import type { ObsSoundRoute } from '../types'

/** How long OBS gets to start reading the feed: it tries again every second. */
const HEARD_WITHIN_MS = 15_000

/**
 * A virtual mixer in OBS: started, sent there and heard, in place of the one that played; or taken out of OBS and
 * stopped. One that OBS doesn't get to hear leaves both mixers as they were.
 */
export const churchHubRoute = {
  start: async (
    writer: BroadcastWriter,
    mixerId: string = playingMixerId(),
  ) => {
    const why = whyNotMix(mixerId)
    if (why) throw why
    const groupId = randomUUID()
    const before = [...new Set([mixerId, playingMixerId()])].map(mixPlace)
    const [now] = before
    const plays = mixerId === playingMixerId() && now?.enabled
    try {
      if (!plays || now.target !== 'obs') feedsGone()
      await placeMixes(
        [{ mixerId, enabled: true, target: 'obs' }],
        writer,
        groupId,
      )
      if (await waitForMixFeed(HEARD_WITHIN_MS)) {
        await hearMix()
        return
      }
      throw new Error(`OBS did not read it within ${HEARD_WITHIN_MS / 1000} s`)
    } catch (error) {
      mixingLogger.warn('OBS sound: the virtual mixer could not take over', {
        error: String(error),
      })
      await placeMixes(before, writer, groupId)
      throw new MixingConflictError(
        `The virtual mixer could not take over in OBS, which keeps the sound it had: ${String(error)}`,
        text('obsSound.notHeard'),
      )
    }
  },
  stop: async (writer) => {
    const mixerId = playingMixerId()
    if (mixPlace(mixerId).target !== 'obs') return
    await placeMixes(
      [{ mixerId, enabled: false, target: 'none' }],
      writer,
      randomUUID(),
    )
  },
} satisfies ObsSoundRoute
