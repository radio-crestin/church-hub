import { broadcastRun, setBroadcastRun } from './broadcastRun'
import { recoverBroadcast } from './recoverBroadcast'
import { onAudioEvent } from '../../audio/audioSidecarClient'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { addBroadcastEvent } from '../events/broadcastEvents'
import {
  broadcastFrame,
  type EngineBroadcastMeters,
} from '../meters/broadcastFrame'
import { emitBroadcastMeterFrame } from '../meters/broadcastMeterFrames'
import { feedChanged, feedsGone } from '../output/feedStates'
import { renderEnded, renderProgressed } from '../render/renderState'
import type { BroadcastEvent, FeedStatus } from '../types'

function stoppedByItself(problem: string): void {
  if (!broadcastRun().running) return
  mixingLogger.warn('Broadcast mix: stopped by itself', { problem })
  setBroadcastRun({ running: false, deviceId: null, problem })
  feedsGone()
  emitMixingEvent({ type: 'broadcast' })
  recoverBroadcast()
}

/**
 * Follows the broadcast mix's events: its meters go to the pages watching
 * them; its log lines are kept (broadcast_events); a feed's state can fail
 * OBS over to the backup; a render's progress and report are kept; and when
 * it stops by itself (the card went, the mix failed, the audio process
 * died) while enabled, it starts again (recoverBroadcast).
 */
export function watchBroadcastEvents(): void {
  onAudioEvent((event) => {
    switch (event.event) {
      case 'broadcast.meters':
        emitBroadcastMeterFrame(
          broadcastFrame(event as unknown as EngineBroadcastMeters),
        )
        return
      case 'broadcast.event':
        addBroadcastEvent(event as unknown as BroadcastEvent)
        return
      case 'broadcast.state': {
        if (event.running === false)
          stoppedByItself(String(event.problem ?? 'stopped'))
        for (const feed of (event.feeds ?? []) as FeedStatus[])
          feedChanged(feed)
        if ('leg' in event || 'profile' in event || 'content' in event) {
          emitMixingEvent({ type: 'broadcast' })
        }
        return
      }
      case 'broadcast.renderProgress':
        renderProgressed(Number(event.progress))
        return
      case 'broadcast.renderDone':
        renderEnded(
          event.report ?? null,
          event.error ? String(event.error) : null,
        )
        return
      case 'broadcast.playEnded':
        emitMixingEvent({ type: 'broadcast' })
        return
      case 'process.exited':
        stoppedByItself('processExited')
        renderEnded(null, 'The audio process stopped')
    }
  })
}
