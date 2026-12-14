import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SegmentedControl } from '~/features/presentation/components/screen-editor/SegmentedControl'
import { useMixWriter } from '../../hooks/useMixWriter'
import { ConsoleGate } from '../ConsoleGate'
import { StripDesk } from '../strip/StripDesk'

type Layer = 'channels' | 'buses'

interface MixerTabProps {
  onOpenSetup: () => void
}

/** The whole console, a layer at a time (channels or buses), with the main mix always at the end. */
export function MixerTab({ onOpenSetup }: MixerTabProps) {
  const { t } = useTranslation('mixing')
  const write = useMixWriter()
  const [layer, setLayer] = useState<Layer>('channels')

  return (
    <ConsoleGate onOpenSetup={onOpenSetup}>
      {(mix, frozen) => (
        <>
          <div className="w-full max-w-xs" data-testid="mixing-layer">
            <SegmentedControl
              value={layer}
              onChange={setLayer}
              options={[
                { value: 'channels', label: t('mixer.channels') },
                { value: 'buses', label: t('mixer.buses') },
              ]}
            />
          </div>
          <StripDesk
            label={t(`mixer.${layer}`)}
            strips={layer === 'channels' ? mix.channels : mix.buses}
            main={mix.main}
            disabled={frozen}
            onWrite={write}
          />
        </>
      )}
    </ConsoleGate>
  )
}
