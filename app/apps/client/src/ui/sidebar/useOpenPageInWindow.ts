import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import type { SidebarPageTarget } from './openPageElsewhere'
import { openPageInWindow } from './openPageInWindow'

/** Opens a sidebar page in its own window, saying so if the browser blocks it. */
export function useOpenPageInWindow() {
  const { t } = useTranslation('sidebar')
  const { showToast } = useToast()

  return useCallback(
    async (page: SidebarPageTarget) => {
      if (!(await openPageInWindow(page))) {
        showToast(t('contextMenu.windowBlocked'), 'info')
      }
    },
    [t, showToast],
  )
}
