import type { ObsRequester } from '../obsRequester'

/** Mutes or unmutes an input in OBS. */
export async function setMuted(
  obs: ObsRequester,
  inputName: string,
  inputMuted: boolean,
): Promise<void> {
  await obs.request('SetInputMute', { inputName, inputMuted })
}
