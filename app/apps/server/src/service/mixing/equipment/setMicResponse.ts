import { getProfile } from './getProfile'
import { saveMicChange } from './saveMicChange'
import type { MicProfile, ResponseCurve } from './types'

/** Stores a response curve on a mic profile (a built-in model is saved first); null removes it. */
export function setMicResponse(
  idOrName: string,
  curve: ResponseCurve | null,
): MicProfile {
  const { frequencyResponse: _old, ...mic } = getProfile(idOrName, 'mic')
  return saveMicChange(curve ? { ...mic, frequencyResponse: curve } : mic)
}
