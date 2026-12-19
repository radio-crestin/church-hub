import { OBS_FEEDS } from './obsFeedNames'
import { obsFeedStatus, setObsFeedStatus } from './obsFeedStatus'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { obsRequester } from '../../obs/obsRequester'
import { addBroadcastEvent } from '../events/broadcastEvents'

/**
 * Puts OBS on the backup feed (`backup`) or back on the mix: one input unmuted, the other muted. Without OBS
 * nothing to switch. A failed switch is logged and kept in the events; it is never thrown, as a feed's state
 * change calls it.
 */
export async function swapObsFeeds(
  backup: boolean,
  why: string,
): Promise<void> {
  if (!obsConnection.isConnected()) return
  const obs = obsRequester()
  try {
    for (const feed of OBS_FEEDS) {
      const muted = (feed.id === 'backup') !== backup
      await obs.request('SetInputMute', {
        inputName: feed.name,
        inputMuted: muted,
      })
    }
  } catch (error) {
    mixingLogger.error('Broadcast mix: OBS could not switch feeds', {
      backup,
      error: String(error),
    })
    addBroadcastEvent({
      at: Date.now(),
      kind: 'error',
      message: `OBS could not switch feeds: ${String(error)}`,
    })
    return
  }
  const status = obsFeedStatus()
  if (status) {
    setObsFeedStatus({
      ...status,
      failedOver: backup,
      inputs: status.inputs.map((input) => ({
        ...input,
        muted: (input.name === OBS_FEEDS[1].name) !== backup,
      })),
    })
  }
  addBroadcastEvent({
    at: Date.now(),
    kind: 'output',
    message: `OBS plays the ${backup ? 'backup' : 'mix'}: ${why}`,
  })
  emitMixingEvent({ type: 'broadcast' })
}
