import type { TFunction } from 'i18next'

import { MixingRequestError } from '../../service/MixingRequestError'
import { errorPlanText } from '../../utils/errorPlanText'
import { mixingErrorKey } from '../../utils/mixingErrorKey'
import { planText } from '../../utils/planText'

export type SetupAction = 'plan' | 'apply' | 'undo'

/**
 * Why planning, applying or undoing the console setup failed, in plain words
 * (`mixing` namespace): the server's own words when it said them (a recording
 * or the playback holding the console, 409 `data.text`), else a plan it can't
 * lay out (400), and an apply or undo on a plan that is out of date or that
 * the console didn't take whole (400, 409). Anything else says what any
 * mixing request says.
 */
export function setupErrorText(
  action: SetupAction,
  error: unknown,
  t: TFunction,
): string {
  const said = errorPlanText(error)
  if (said) return planText(said, t)
  const status = error instanceof MixingRequestError ? error.status : 0
  return t(
    status === 400 || status === 409
      ? `consoleSetup.errors.${action}`
      : mixingErrorKey(error),
  )
}
