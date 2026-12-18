import type { TFunction } from 'i18next'

import { MixingRequestError } from '../../service/MixingRequestError'
import { mixingErrorKey } from '../../utils/mixingErrorKey'

/** Why a Host FX request failed: the server's own explanation for a refused request (400) or the engine's (a ping that didn't come back), else the plain reason. */
export function hostFxErrorText(error: unknown, t: TFunction): string {
  if (
    error instanceof MixingRequestError &&
    (error.status === 400 || error.source === 'audio')
  ) {
    return error.message
  }
  return t(mixingErrorKey(error))
}
