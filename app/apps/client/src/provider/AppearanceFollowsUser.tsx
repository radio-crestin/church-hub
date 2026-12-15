import { useEffect } from 'react'

import { useI18n } from './i18n-provider'
import { usePermissions } from './permissions-provider'
import { useTheme } from './theme-provider'

/**
 * Reads the language and theme again whenever another user is signed in:
 * the church computer's admin gets the church's, a phone's member their own.
 */
export function AppearanceFollowsUser() {
  const { userId, isLoading } = usePermissions()
  const { reload: reloadTheme } = useTheme()
  const { reload: reloadLanguage } = useI18n()

  useEffect(() => {
    if (isLoading) return
    void reloadTheme()
    void reloadLanguage()
  }, [userId, isLoading, reloadTheme, reloadLanguage])

  return null
}
