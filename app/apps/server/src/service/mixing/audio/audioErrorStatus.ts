import type { AudioProcessError } from './audioProcessError'

/** The HTTP status for what the audio process said: missing or stopped 503, a device that refused 409, else 500. */
export function audioErrorStatus(error: AudioProcessError): number {
  if (error.code === 'unavailable' || error.code === 'timeout') return 503
  if (error.code === 'failed') return 409
  return 500
}
