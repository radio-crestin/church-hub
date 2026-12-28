import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { usePermissions } from '~/provider/permissions-provider'
import { AnalysisCard } from '../../agents/components/analysis/AnalysisCard'
import { HearingCard } from '../../agents/components/hearing/HearingCard'

/** Settings › Mixing › Listening and analysis: whether an audio model may hear clips, off this computer, and the Python and Rust agents measure sound with. */
export function AnalysisSettingsPage() {
  const { t } = useTranslation('mixing')
  const canSetup = usePermissions().hasPermission('mixing.setup')
  return (
    <SettingsSubpage
      title={t('settingsPages.rail.analysis')}
      testId="mixing-settings-analysis"
    >
      <HearingCard canSetup={canSetup} />
      <AnalysisCard canSetup={canSetup} />
    </SettingsSubpage>
  )
}
