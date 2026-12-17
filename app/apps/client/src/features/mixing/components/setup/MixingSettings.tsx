import { useTranslation } from 'react-i18next'

import { SegmentedControl } from '~/features/presentation/components/screen-editor/SegmentedControl'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { PanesTable } from './PanesTable'
import { SetupCard } from './SetupCard'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import {
  infoLineSetting,
  STRIP_SIZES,
  stripSizeSetting,
} from '../../utils/mixingSettings'

/** This device's Mixing settings: strip size, the info line, and the panes each view opens with. */
export function MixingSettings() {
  const { t } = useTranslation('mixing')
  const [size, setSize] = usePersistedStore(stripSizeSetting)
  const [infoLine, setInfoLine] = usePersistedStore(infoLineSetting)

  return (
    <>
      <SetupCard
        title={t('settings.strips.title')}
        description={t('settings.strips.description')}
        testId="mixing-settings-strips"
      >
        <div
          className="mt-3 max-w-sm"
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
      </SetupCard>
      <SetupCard title={t('settings.infoLine.title')}>
        <SwitchRow
          label={t('settings.infoLine.label')}
          description={t('settings.infoLine.description')}
          checked={infoLine}
          onCheckedChange={setInfoLine}
          testId="mixing-setting-info-line"
        />
      </SetupCard>
      <SetupCard
        title={t('settings.panes.title')}
        description={t('settings.panes.description')}
        testId="mixing-settings-panes"
      >
        <PanesTable />
      </SetupCard>
    </>
  )
}
