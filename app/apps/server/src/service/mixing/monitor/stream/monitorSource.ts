import { monitorChannels } from './monitorChannels'
import { MonitorRefusal } from './monitorRefusal'
import { MixingInputError } from '../../console/mixingErrors'
import { loopAudioDevice } from '../../listen/loopAudioDevice'
import { BROADCAST_MIX, partOfMixKey } from '../virtual/virtualMixKey'
import { virtualSource } from '../virtual/virtualSource'

/** What the audio process is to stream for a mix, with the mix's label; refused (with its code) when it can't. */
export async function monitorSource(
  mixKey: string,
): Promise<{ label: string; params: Record<string, unknown> }> {
  const part = partOfMixKey(mixKey)
  if (part || mixKey === BROADCAST_MIX) return virtualSource(part)
  const { label, channels } = await monitorChannels(mixKey)
  const card = await loopAudioDevice().catch((error: unknown) => {
    if (!(error instanceof MixingInputError)) throw error
    throw new MonitorRefusal('noAudioDevice', error.message)
  })
  return {
    label,
    params: {
      deviceId: card.device.id,
      channels,
      ...(card.sampleRate && { sampleRate: card.sampleRate }),
    },
  }
}
