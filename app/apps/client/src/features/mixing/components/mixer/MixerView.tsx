import { useTranslation } from 'react-i18next'

import { useMediaQuery } from '~/hooks/useMediaQuery'
import { useMixWriter } from '../../hooks/useMixWriter'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import { mixerGroups } from '../../utils/mixerGroups'
import { stripSizeSetting } from '../../utils/mixingSettings'
import { ConsoleGate } from '../ConsoleGate'
import { StripDesk } from '../strip/StripDesk'
import { StripGroup } from '../strip/StripGroup'

interface MixerViewProps {
  onOpenSetup: () => void
}

/**
 * The full desk: inputs, returns, buses, sends, matrices and DCAs in groups
 * that fold, the main mix pinned right. Strips come in the size chosen in
 * Settings › Mixing › Layout; a phone always shows compact ones.
 */
export function MixerView({ onOpenSetup }: MixerViewProps) {
  const { t } = useTranslation('mixing')
  const write = useMixWriter()
  const [chosen] = usePersistedStore(stripSizeSetting)
  const isPhone = useMediaQuery('(max-width: 767px)')
  const size = isPhone ? 'compact' : chosen

  return (
    <ConsoleGate onOpenSetup={onOpenSetup}>
      {(mix, frozen) => (
        <div
          data-testid="mixing-desk"
          data-strip-size={size}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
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
        </div>
      )}
    </ConsoleGate>
  )
}
