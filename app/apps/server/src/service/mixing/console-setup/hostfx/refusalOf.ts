import { AudioProcessError } from '../../audio/audioProcessError'
import {
  MixingConflictError,
  MixingInputError,
} from '../../console/mixingErrors'

/**
 * What refused a Host FX step, in words: the routing rules or the console
 * (MixingInputError, MixingConflictError) or the audio engine. Anything else
 * is a bug and is thrown on.
 */
export function refusalOf(error: unknown): string {
  if (
    error instanceof MixingInputError ||
    error instanceof MixingConflictError ||
    error instanceof AudioProcessError
  )
    return error.message
  throw error
}
