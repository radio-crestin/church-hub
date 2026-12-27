import { monitorChannels } from './monitorChannels'
import { MonitorRefusal } from './monitorRefusal'
import { broadcastRun } from '../../broadcast/engine/broadcastRun'
import { MixingInputError } from '../../console/mixingErrors'
import { loopAudioDevice } from '../../listen/loopAudioDevice'

/** Church Hub's virtual mixer as a mix to listen to: what it plays now, whether or not it goes anywhere. */
export const BROADCAST_MIX = 'broadcast'

/** What the audio process is to stream for a mix, with the mix's label; refused (with its code) when it can't. */
export async function monitorSource(
  mixKey: string,
): Promise<{ label: string; params: Record<string, unknown> }> {
  if (mixKey === BROADCAST_MIX) {
    if (!broadcastRun().running) {
      throw new MonitorRefusal('mixOff', "The broadcast mix isn't running.")
    }
    return { label: 'Broadcast mix', params: { source: 'broadcast' } }
  }
  const { label, channels } = await monitorChannels(mixKey)
  const card = await loopAudioDevice().catch((error: unknown) => {
    if (!(error instanceof MixingInputError)) throw error
    throw new MonitorRefusal('noAudioDevice', error.message)
  })
  if (Math.max(...channels) > card.device.inputs) {
    throw new MonitorRefusal(
      'channelNotOnCard',
      `${card.device.name} has ${card.device.inputs} inputs; the mix is on USB ${channels.join(', ')}.`,
    )
  }
  return {
    label,
    params: {
      deviceId: card.device.id,
      channels,
      ...(card.sampleRate && { sampleRate: card.sampleRate }),
    },
  }
}
