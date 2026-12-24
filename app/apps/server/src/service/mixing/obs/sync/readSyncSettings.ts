import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { soundDelay } from '../hold/soundDelay'
import { looksLikeMixer } from '../inventory/looksLikeMixer'
import { readCamera } from '../inventory/readCamera'
import type { ObsRequester } from '../obsRequester'
import { syncState } from '../run/syncState'
import type { SyncSettings } from '../types'

/** What OBS has now for these sources: the audio's sync offset (its other way into OBS too) and each camera's Render Delay. */
export async function readSyncSettings(
  obs: ObsRequester,
  audioName: string,
  cameraNames: string[],
  otherName?: string,
): Promise<SyncSettings> {
  const offsetOf = async (inputName: string) => {
    const { inputAudioSyncOffset } = await obs.request<{
      inputAudioSyncOffset: number
    }>('GetInputAudioSyncOffset', { inputName })
    const mixers =
      inputName === OBS_FEED ||
      looksLikeMixer(inputName) ||
      syncState().sounds?.find((s) => s.name === inputName)?.delayMs !==
        undefined
    return {
      name: inputName,
      offsetMs: inputAudioSyncOffset,
      ...(mixers && { delayMs: await soundDelay(obs, inputName) }),
    }
  }
  const [audio, other, cameras] = await Promise.all([
    offsetOf(audioName),
    otherName ? offsetOf(otherName) : undefined,
    Promise.all(cameraNames.map((name) => readCamera(obs, name))),
  ])
  return {
    audio,
    ...(other && { other }),
    cameras: cameras.map((c) => ({
      name: c.name,
      renderDelayMs: c.renderDelayMs,
    })),
  }
}
