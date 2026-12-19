import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { usePermissions } from '~/provider/permissions-provider'
import { HearingCard } from '../../agents/components/hearing/HearingCard'

/** Settings › Mixing › Hearing: whether agents may have clips heard by an audio model, off this computer. */
export function HearingSettingsPage() {
  const { t } = useTranslation('mixing')
  const { hasPermission } = usePermissions()
  return (
    <SettingsSubpage
      title={t('settingsPages.rail.hearing')}
      testId="mixing-settings-hearing"
    >
      <HearingCard canSetup={hasPermission('mixing.setup')} />
    </SettingsSubpage>
  )
}
