import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { usePermissions } from '~/provider/permissions-provider'
import { AnalysisCard } from '../../agents/components/analysis/AnalysisCard'

/** Settings › Mixing › Python: the Python and Rust agents analyse sound with. */
export function PythonSettingsPage() {
  const { t } = useTranslation('mixing')
  const { hasPermission } = usePermissions()
  return (
    <SettingsSubpage
      title={t('settingsPages.rail.python')}
      description={t('settingsPages.python.description')}
      testId="mixing-settings-python"
    >
      <AnalysisCard canSetup={hasPermission('mixing.setup')} />
    </SettingsSubpage>
  )
}
