import { AudioProcessError } from '../../audio/audioProcessError'
import { audioRequest } from '../../audio/audioSidecarClient'
import { MixingInputError } from '../../console/mixingErrors'

/** How long the client waits past the audio process's own limit, so its `timeout` answer arrives first. */
const CLIENT_MARGIN_MS = 5_000

export type AcousticsAction =
  | 'predict'
  | 'roomView'
  | 'analyze'
  | 'analyzeMix'
  | 'render'

/**
 * Asks the audio process's room-acoustics maths for `action`
 * (`acoustics.predict`, …), bounded by `timeoutMs` there. A request the maths
 * refuses (`bad_request`: a room it can't model, a capture it can't read)
 * carries a message for the user, so it is the caller's input error.
 */
export async function acousticsRequest<T>(
  action: AcousticsAction,
  args: Record<string, unknown>,
  timeoutMs: number,
): Promise<T> {
  try {
    return await audioRequest<T>(
      `acoustics.${action}`,
      { ...args, timeoutMs },
      timeoutMs + CLIENT_MARGIN_MS,
    )
  } catch (error) {
    if (error instanceof AudioProcessError && error.code === 'bad_request') {
      throw new MixingInputError(error.message)
    }
    throw error
  }
}
