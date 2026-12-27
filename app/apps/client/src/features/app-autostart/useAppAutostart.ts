import { invoke } from '@tauri-apps/api/core'
import { disable, isEnabled } from '@tauri-apps/plugin-autostart'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { isTauri } from '~/utils/isTauri'
import { createLogger } from '~/utils/logger'

const logger = createLogger('app:autostart')

/**
 * Whether Church Hub opens when this computer starts: the desktop app
 * registers itself with the system (tauri-plugin-autostart). `enabled` is
 * null anywhere but in the desktop app, and until the system answers.
 */
export function useAppAutostart() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const [enabled, setEnabled] = useState<boolean | null>(null)

  useEffect(() => {
    if (!isTauri()) return
    isEnabled()
      .then(setEnabled)
      .catch((error) => {
        logger.error('Could not read the autostart setting:', error)
      })
  }, [])

  const change = async (on: boolean) => {
    try {
      if (on) await invoke('enable_autostart')
      else await disable()
      setEnabled(await isEnabled())
    } catch (error) {
      logger.error('Could not change the autostart setting:', error)
      showToast(t('sections.startup.error'), 'error')
    }
  }

  return { enabled, change }
}
