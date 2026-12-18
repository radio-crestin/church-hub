import type { TFunction } from 'i18next'

import { engineText } from './engineText'
import { MixingRequestError } from '../../service/MixingRequestError'
import { errorPlanText } from '../../utils/errorPlanText'
import { mixingErrorKey } from '../../utils/mixingErrorKey'
import { planText } from '../../utils/planText'

/**
 * Why a Host FX request failed, in the person's language: what the server
 * said for a person, the engine's reason (a ping that didn't come back), a
 * refusal (400) the app has no words for yet as the server wrote it, else
 * the plain reason.
 */
export function hostFxErrorText(error: unknown, t: TFunction): string {
  if (!(error instanceof MixingRequestError)) return t(mixingErrorKey(error))
  const said = errorPlanText(error)
  if (said) return planText(said, t)
  if (error.source === 'audio') return engineText(error.message, t)
  if (error.status === 400) return error.message
  return t(mixingErrorKey(error))
}
