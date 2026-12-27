import { NO_AUDIO, NOT_IN_OBS } from './inputKinds'
import { ObsRequestError } from '../../../livestream/obs/ObsRequestError'
import type { ObsRequester } from '../obsRequester'

export interface AudioState {
  syncOffsetMs: number
  muted: boolean
}

/** An input's sync offset and mute, or null when it has no audio or is no longer in OBS. */
export async function readAudioState(
  obs: ObsRequester,
  inputName: string,
): Promise<AudioState | null> {
  try {
    const [{ inputAudioSyncOffset }, { inputMuted }] = await Promise.all([
      obs.request<{ inputAudioSyncOffset: number }>('GetInputAudioSyncOffset', {
        inputName,
      }),
      obs.request<{ inputMuted: boolean }>('GetInputMute', { inputName }),
    ])
    return { syncOffsetMs: inputAudioSyncOffset, muted: inputMuted }
  } catch (error) {
    if (
      error instanceof ObsRequestError &&
      [NO_AUDIO, NOT_IN_OBS].includes(error.code)
    )
      return null
    throw error
  }
}
