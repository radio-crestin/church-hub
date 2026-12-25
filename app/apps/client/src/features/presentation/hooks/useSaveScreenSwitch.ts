import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast/useToast'
import { useUpsertScreen } from './useUpsertScreen'
import { createLogger } from '../../../utils/logger'
import type { Screen } from '../types'
import { setDisplayAlwaysOnTop } from '../utils/openDisplayWindow'

const logger = createLogger('app:screen')

/**
 * The per-screen switches saved straight away, each with the i18n group
 * (`settings:sections.screens.<group>`) holding its toasts.
 */
const SWITCH_MESSAGES = {
  openOnStartup: 'openOnStartup',
  isFullscreen: 'fullscreen',
  alwaysOnTop: 'alwaysOnTop',
  closeOnEscape: 'closeOnEscape',
  showChords: 'showChords',
  followsPresentation: 'followsPresentation',
} as const

export type ScreenSwitch = keyof typeof SWITCH_MESSAGES

/** Saves one of a screen's switches, with a toast saying what changed. */
export function useSaveScreenSwitch() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const upsertScreen = useUpsertScreen()

  const save = async (
    screen: Pick<Screen, 'id' | 'name' | 'type' | 'isActive'>,
    key: ScreenSwitch,
    value: boolean,
  ) => {
    const keyPrefix = `sections.screens.${SWITCH_MESSAGES[key]}`
    try {
      await upsertScreen.mutateAsync({
        id: screen.id,
        name: screen.name,
        type: screen.type,
        [key]: value,
      })
      // An open window follows at once; the others take it when they open.
      if (key === 'alwaysOnTop' && screen.isActive) {
        await setDisplayAlwaysOnTop(screen.id, value)
      }
      showToast(t(`${keyPrefix}.${value ? 'enabled' : 'disabled'}`), 'success')
    } catch (error) {
      logger.error(`Failed to save ${key} of screen ${screen.id}:`, error)
      showToast(t(`${keyPrefix}.error`), 'error')
    }
  }

  return { save, isPending: upsertScreen.isPending }
}
