import type { TFunction } from 'i18next'

import { MixingRequestError } from '../../service/MixingRequestError'
import { errorPlanText } from '../../utils/errorPlanText'
import { mixingErrorKey } from '../../utils/mixingErrorKey'
import { planText } from '../../utils/planText'

/** A broadcast tool's refusal in words: the mix's own reason for a setup or a value it refuses, else the usual. */
export function broadcastErrorText(error: unknown, t: TFunction): string {
  if (!(error instanceof MixingRequestError)) return t(mixingErrorKey(error))
  const said = errorPlanText(error)
  if (said) return planText(said, t)
  if (error.status === 409) return t('broadcast.errors.onAirRefused')
  if (error.status === 400) return error.message
  return t(mixingErrorKey(error))
}
