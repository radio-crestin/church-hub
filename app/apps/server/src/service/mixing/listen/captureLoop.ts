import type { LoopHeard } from './types'
import { audioRequest } from '../audio/audioSidecarClient'

/**
 * Hears the solo loop on `usbChannels` (the device's 1-based inputs: the USB
 * sends carrying it) for `seconds`, through the audio process: listen.start,
 * then listen.stop. A listen the server never stops ends in the audio
 * process by itself.
 */
export async function captureLoop(
  deviceId: string,
  usbChannels: number[],
  seconds: number,
): Promise<LoopHeard> {
  const { id } = await audioRequest<{ id: number }>('listen.start', {
    deviceId,
    channels: usbChannels,
  })
  await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
  return audioRequest<LoopHeard>('listen.stop', { id })
}
