import type { AudioDevice } from '../../audio/types'
import { captureLoop } from '../../listen/captureLoop'
import type { ChannelLevels } from '../../signal/levels/types'

/**
 * Records the mic's input of the sound card for `seconds` through the audio
 * process (listen.start/stop: measured there, nothing kept on disk) and
 * reads its level. It joins the card's stream when Host FX, a recording or a
 * monitor has it open, at their rate, so nothing is stopped for it. Its
 * noise floor is the window's quietest tenth; with no gated level, the peak
 * stands in for the level while the source sounded.
 */
export async function hearOnCard(
  card: { device: AudioDevice; sampleRate: number },
  channel: number,
  seconds: number,
): Promise<ChannelLevels> {
  const heard = await captureLoop(card, [channel], seconds)
  const [levels] = heard.channels
  if (!levels) throw new Error(`The audio process heard no channel ${channel}`)
  return {
    channel,
    peakDbfs: levels.peakDbfs,
    averageDbfs: levels.rmsDbfs,
    noiseFloorDbfs: levels.noiseFloorDbfs,
    floorFromPreRoll: false,
  }
}
