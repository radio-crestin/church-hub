import { AudioProcessError } from '../../audio/audioProcessError'
import { type PlanText, text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'

/** Why a take ended interrupted when its stop failed: the audio process didn't answer in time, or said why. */
export function stopFailedText(error: unknown): PlanText {
  if (error instanceof AudioProcessError && error.code === 'timeout') {
    return text('recordingError.stopTimedOut')
  }
  const detail = error instanceof Error ? error.message : String(error)
  return text('recordingError.stopFailed', { detail: rawText(detail) })
}
