import { useTranslation } from 'react-i18next'

import { useDebugMode } from '~/hooks/useDebugMode'
import { SwitchRow } from '~/ui/switch/SwitchRow'

/** Turns on the WebSocket debug panel. */
export function DebugModeSetting() {
  const { t } = useTranslation('settings')
  const { isDebugMode, setDebugMode, isLoading, isSaving } = useDebugMode()

  return (
    <SwitchRow
      label={t('sections.debug.title')}
      description={t('sections.debug.description')}
      checked={isDebugMode}
      onCheckedChange={(enabled) => void setDebugMode(enabled)}
      disabled={isLoading || isSaving}
      testId="debug-mode-switch"
    />
  )
}
