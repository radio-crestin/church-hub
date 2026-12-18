import { readCamera } from '../inventory/readCamera'
import type { ObsRequester } from '../obsRequester'
import type { SyncSettings } from '../types'

/** What OBS has now for these sources: the audio's sync offset and each camera's Render Delay. */
export async function readSyncSettings(
  obs: ObsRequester,
  audioName: string,
  cameraNames: string[],
): Promise<SyncSettings> {
  const [{ inputAudioSyncOffset }, cameras] = await Promise.all([
    obs.request<{ inputAudioSyncOffset: number }>('GetInputAudioSyncOffset', {
      inputName: audioName,
    }),
    Promise.all(cameraNames.map((name) => readCamera(obs, name))),
  ])
  return {
    audio: { name: audioName, offsetMs: inputAudioSyncOffset },
    cameras: cameras.map((c) => ({
      name: c.name,
      renderDelayMs: c.renderDelayMs,
    })),
  }
}
