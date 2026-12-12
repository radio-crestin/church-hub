import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'

const logger = createLogger('shared-screens')

/** Copies a link; true once it is on the clipboard, else says why not. */
export function useCopyLink() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  return async (url: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(url)
      return true
    } catch (error) {
      logger.warn('Link not copied', error)
      showToast(t('sections.screens.toast.copyError'), 'error')
      return false
    }
  }
}
