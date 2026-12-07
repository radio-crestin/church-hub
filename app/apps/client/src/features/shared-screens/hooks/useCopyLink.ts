import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'

const logger = createLogger('shared-screens')

/** Copies a live link, and says so. */
export function useCopyLink() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  return async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      showToast(t('sections.screens.share.copied'), 'success')
    } catch (error) {
      logger.warn('Live link not copied', error)
      showToast(t('sections.screens.toast.copyError'), 'error')
    }
  }
}
