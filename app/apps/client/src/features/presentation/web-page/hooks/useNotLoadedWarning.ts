import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import type { OpenWebPage } from '../types'

/** Tells who works a page that a link in it led nowhere: it stays as it was. */
export function useNotLoadedWarning({ status, error }: OpenWebPage) {
  const { t } = useTranslation('presentation')
  const { showToast } = useToast()
  const reason = status === 'ready' ? error : null
  useEffect(() => {
    if (reason) showToast(t(`webPage.errors.${reason}`), 'error')
  }, [reason, showToast, t])
}
