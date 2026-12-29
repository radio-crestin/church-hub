import { useTranslation } from 'react-i18next'

import { TabsList } from './TabsList'
import { Picker } from '../../mixers/components/Picker'
import type { MixingTabsState } from '../hooks/useMixingTabs'

/** The end of the row: the list of every tab, which says how many are hidden. */
export function TabsPicker({ tabs }: { tabs: MixingTabsState }) {
  const { t } = useTranslation('mixing')
  const hidden = tabs.arrangement.hiddenCount
  const name = hidden ? t('tabs.listHidden', { count: hidden }) : t('tabs.list')
  return (
    <Picker
      label={name}
      listLabel={t('tabs.arrange')}
      align="end"
      widthClass="md:w-96"
      testId="mixing-tabs-list-button"
      listTestId="mixing-tabs-list"
      list={(close) => <TabsList tabs={tabs} onOpenedWindow={close} />}
    >
      <span className="font-medium whitespace-nowrap text-fg-label">
        {name}
      </span>
    </Picker>
  )
}
