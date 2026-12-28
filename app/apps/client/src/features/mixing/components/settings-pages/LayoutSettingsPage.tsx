import { useTranslation } from 'react-i18next'

import { SegmentedControl } from '~/features/presentation/components/screen-editor/SegmentedControl'
import { SettingsSubpage } from '~/features/settings'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { PanesTable } from './PanesTable'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import { STRIP_SIZES, stripSizeSetting } from '../../utils/mixingSettings'

/** Settings › Mixing › Layout, this device's: strip size and the panes each view opens with. */
export function LayoutSettingsPage() {
  const { t } = useTranslation('mixing')
  const [size, setSize] = usePersistedStore(stripSizeSetting)

  return (
    <SettingsSubpage
      title={t('settingsPages.rail.layout')}
      testId="mixing-settings-layout"
    >
      <SettingsSection
        title={t('settings.strips.title')}
        description={t('settings.strips.description')}
        testId="mixing-settings-strips"
      >
        <div
          className="max-w-sm"
          data-testid="mixing-strip-size"
          data-strip-size={size}
        >
          <SegmentedControl
            value={size}
            onChange={setSize}
            options={STRIP_SIZES.map((value) => ({
              value,
              label: t(`mixer.size.${value}`),
            }))}
          />
        </div>
      </SettingsSection>
      <SettingsSection
        title={t('settings.panes.title')}
        description={t('settings.panes.description')}
        testId="mixing-settings-panes"
      >
        <PanesTable />
      </SettingsSection>
    </SettingsSubpage>
  )
}
