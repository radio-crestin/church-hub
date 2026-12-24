import { TAKEN_MS } from './setAudioOffset'
import type { ObsRequester } from '../obsRequester'

/**
 * Makes OBS play an input where its sync offset says. When a Media Source's feed breaks off and comes back, OBS
 * (libobs `source_output_audio_data`) may add the new sound at the end of the old and leave the offset out until it
 * changes: so it moves by 1 ms, and back.
 */
export async function retakeOffset(
  obs: ObsRequester,
  inputName: string,
): Promise<void> {
  const { inputAudioSyncOffset: offset } = await obs.request<{
    inputAudioSyncOffset: number
  }>('GetInputAudioSyncOffset', { inputName })
  if (offset === 0) return
  const set = (inputAudioSyncOffset: number) =>
    obs.request('SetInputAudioSyncOffset', { inputName, inputAudioSyncOffset })
  // Never through 0, which OBS leaves out too (setAudioOffset), nor past its limits.
  await set(Math.abs(offset) > 1 ? offset - Math.sign(offset) : offset * 2)
  await Bun.sleep(TAKEN_MS)
  await set(offset)
}
