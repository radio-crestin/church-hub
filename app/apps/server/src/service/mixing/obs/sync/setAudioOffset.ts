import type { ObsRequester } from '../obsRequester'

/** One block of a source's sound in OBS is 20 ms at most: by now OBS has used the offset. */
export const TAKEN_MS = 150

/**
 * Sets an input's audio sync offset, in whole ms. OBS (libobs `source_output_audio_data`) leaves the sound where it
 * is when the offset leaves exactly 0 while the input plays, until the next change: so 1 ms goes first.
 */
export async function setAudioOffset(
  obs: ObsRequester,
  inputName: string,
  offsetMs: number,
): Promise<void> {
  const wanted = Math.round(offsetMs)
  const { inputAudioSyncOffset: now } = await obs.request<{
    inputAudioSyncOffset: number
  }>('GetInputAudioSyncOffset', { inputName })
  if (now === wanted) return
  const set = (inputAudioSyncOffset: number) =>
    obs.request('SetInputAudioSyncOffset', { inputName, inputAudioSyncOffset })
  if (now === 0) {
    await set(1)
    await Bun.sleep(TAKEN_MS)
  }
  await set(wanted)
}
