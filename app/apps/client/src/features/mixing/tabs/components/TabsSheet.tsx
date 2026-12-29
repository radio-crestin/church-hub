import { useTranslation } from 'react-i18next'

import { TabsList } from './TabsList'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'
import type { MixingTabsState } from '../hooks/useMixingTabs'

interface TabsSheetProps {
  tabs: MixingTabsState
  onClose: () => void
}

/** A phone's Arrange tabs, from the page's ⋮ menu: a sheet from the bottom. */
export function TabsSheet({ tabs, onClose }: TabsSheetProps) {
  const { t } = useTranslation('mixing')
  return (
    <HostFxDialog
      title={t('tabs.arrange')}
      onClose={onClose}
      testId="mixing-tabs-sheet"
    >
      <TabsList tabs={tabs} onOpenedWindow={onClose} />
    </HostFxDialog>
  )
}
