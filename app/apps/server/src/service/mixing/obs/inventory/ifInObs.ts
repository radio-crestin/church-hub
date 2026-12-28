import { NOT_IN_OBS } from './inputKinds'
import { ObsRequestError } from '../../../livestream/obs/ObsRequestError'

/**
 * What OBS answers about something of its own; null: it is no longer in OBS. An input that is removed stays in OBS's
 * list for about 0.1 s after OBS said it is gone, and anyone may remove one between two requests.
 */
export async function ifInObs<T>(answer: Promise<T>): Promise<T | null> {
  try {
    return await answer
  } catch (error) {
    if (error instanceof ObsRequestError && error.code === NOT_IN_OBS)
      return null
    throw error
  }
}
