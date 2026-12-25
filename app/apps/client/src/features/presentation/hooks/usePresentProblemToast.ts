import { useCallback, useContext } from 'react'
import { useTranslation } from 'react-i18next'

import { ToastContext } from '~/ui/toast/ToastProvider'
import { createLogger } from '~/utils/logger'
import { PresentError } from '../service/PresentError'

const logger = createLogger('app:presentation:problem')

const TOAST_MS = 6000

/**
 * Says why the screens didn't change: no button ever just does nothing. A
 * projector window has no toasts, so nothing of it shows to the church.
 */
export function usePresentProblemToast() {
  const { t } = useTranslation('presentation')
  const toasts = useContext(ToastContext)

  return useCallback(
    (error: Error) => {
      logger.error('The screens did not change', error)
      const problem = error instanceof PresentError ? error.problem : 'failed'
      toasts?.showToast(t(`screensProblem.${problem}`), 'error', {
        duration: TOAST_MS,
      })
    },
    [t, toasts],
  )
}
