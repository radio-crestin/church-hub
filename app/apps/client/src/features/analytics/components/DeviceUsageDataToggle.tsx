import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { useAnalyticsConsent } from '../hooks/useAnalyticsConsent'

const logger = createLogger('analytics')

/** This device's own answer: nothing is sent from it before a yes. */
export function DeviceUsageDataToggle() {
  const { t } = useTranslation('privacy')
  const { showToast } = useToast()
  const { answer, isLoading, isSaving, setAnswer } = useAnalyticsConsent()

  const onChange = async (checked: boolean) => {
    try {
      await setAnswer(checked)
      showToast(t('toggle.saved'), 'success')
    } catch (error) {
      logger.error(`Answer not saved: ${error}`)
      showToast(t('toggle.saveFailed'), 'error')
    }
  }

  return (
    <SwitchRow
      label={t('deviceToggle.label')}
      description={t('deviceToggle.description')}
      checked={answer === 'accepted'}
      onCheckedChange={onChange}
      disabled={isLoading || isSaving}
      testId="device-usage-data-toggle"
    />
  )
}
