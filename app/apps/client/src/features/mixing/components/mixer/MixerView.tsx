import { useTranslation } from 'react-i18next'

import { SegmentedControl } from '~/features/presentation/components/screen-editor/SegmentedControl'
import { usePersistedChoice } from '~/hooks/usePersistedChoice'
import { useMixWriter } from '../../hooks/useMixWriter'
import { mixerGroups } from '../../utils/mixerGroups'
import { ConsoleGate } from '../ConsoleGate'
import type { StripSize } from '../strip/ChannelStrip'
import { StripDesk } from '../strip/StripDesk'
import { StripGroup } from '../strip/StripGroup'

const SIZES: StripSize[] = ['compact', 'standard', 'tall']

interface MixerViewProps {
  onOpenSetup: () => void
}

/** The full desk: inputs, returns, buses, sends, matrices and DCAs in groups that fold, the main mix pinned right. */
export function MixerView({ onOpenSetup }: MixerViewProps) {
  const { t } = useTranslation('mixing')
  const write = useMixWriter()
  const [size, setSize] = usePersistedChoice<StripSize>(
    'mixing-strip-size',
    SIZES,
    'standard',
  )

  return (
    <ConsoleGate onOpenSetup={onOpenSetup}>
      {(mix, frozen) => (
        <>
          <div
            className="w-full max-w-xs"
            data-testid="mixing-strip-size"
            data-strip-size={size}
          >
            <SegmentedControl
              value={size}
              onChange={setSize}
              options={SIZES.map((value) => ({
                value,
                label: t(`mixer.size.${value}`),
              }))}
            />
          </div>
          <StripDesk
            main={mix.main}
            size={size}
            disabled={frozen}
            onWrite={write}
          >
            {mixerGroups(mix).map((group) => (
              <StripGroup
                key={group.key}
                foldKey={group.key}
                label={t(`mixer.groups.${group.key}`)}
                strips={group.strips}
                size={size}
                disabled={frozen}
                onWrite={write}
              />
            ))}
          </StripDesk>
        </>
      )}
    </ConsoleGate>
  )
}
