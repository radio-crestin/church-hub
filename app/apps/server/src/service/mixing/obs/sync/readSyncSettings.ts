import { mixIsAway } from './mixIsAway'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { soundDelay } from '../hold/soundDelay'
import { looksLikeMixer } from '../inventory/looksLikeMixer'
import { readCamera } from '../inventory/readCamera'
import type { ObsRequester } from '../obsRequester'
import { syncState } from '../run/syncState'
import type { HeldSound, SoundOffset, SyncSettings } from '../types'

/** The offset the mix had when it left OBS, with the delay it was right for. */
const asLastSet = (name: string, held?: HeldSound): SoundOffset => ({
  name,
  offsetMs: held?.setMs ?? 0,
  delayMs:
    typeof held?.delayMs === 'number'
      ? held.delayMs + held.offsetMs - held.setMs
      : null,
})

/**
 * What OBS has now for these sources: the audio's sync offset (its other way into OBS too; a mix that is away, what it
 * comes back with) and each camera's Render Delay.
 */
export async function readSyncSettings(
  obs: ObsRequester,
  audioName: string,
  cameraNames: string[],
  otherName?: string,
): Promise<SyncSettings> {
  const offsetOf = async (inputName: string): Promise<SoundOffset> => {
    const held = syncState().sounds?.find((s) => s.name === inputName)
    if (await mixIsAway(obs, inputName)) {
      return asLastSet(inputName, held)
    }
    const { inputAudioSyncOffset } = await obs.request<{
      inputAudioSyncOffset: number
    }>('GetInputAudioSyncOffset', { inputName })
    const mixers =
      inputName === OBS_FEED ||
      looksLikeMixer(inputName) ||
      held?.delayMs !== undefined
    return {
      name: inputName,
      offsetMs: inputAudioSyncOffset,
      ...(mixers && { delayMs: await soundDelay(obs, inputName) }),
      ...(held?.unsure !== undefined &&
        held.setMs === inputAudioSyncOffset && { unsure: held.unsure }),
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
