import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { MemorySection } from '../../agents/components/memory/MemorySection'

/** Settings › Mixing › Agent memory: what agents remember from one session to the next. */
export function AgentMemorySettingsPage() {
  const { t } = useTranslation('mixing')
  return (
    <SettingsSubpage
      title={t('settingsPages.rail.memory')}
      description={t('settingsPages.memory.description')}
      testId="mixing-settings-memory"
    >
      <MemorySection />
    </SettingsSubpage>
  )
}
