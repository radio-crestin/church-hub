import { useTranslation } from 'react-i18next'

import { useMixWriter } from '../../hooks/useMixWriter'
import type { LayerRef, SetupSection } from '../../types'
import { serviceStrips } from '../../utils/serviceStrips'
import { ConsoleGate } from '../ConsoleGate'
import { MixingStateBar } from '../MixingStateBar'
import { MixEditor } from '../mixes/MixEditor'
import { StripDesk } from '../strip/StripDesk'
import { StripGroup } from '../strip/StripGroup'

interface ServiceViewProps {
  /** The mix opened from the browser, if one is. */
  layer: LayerRef | undefined
  onOpenLayer: (layer: LayerRef | undefined) => void
  onOpenSetup: (section?: SetupSection) => void
}

/** Sunday's screen: whether the mix follows the service, the mix being edited, and the strips that matter. */
export function ServiceView({
  layer,
  onOpenLayer,
  onOpenSetup,
}: ServiceViewProps) {
  const { t } = useTranslation('mixing')
  const write = useMixWriter()

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto scrollbar-thin">
      <MixingStateBar onOpenLayer={onOpenLayer} />
      {layer && (
        <MixEditor layer={layer} onClose={() => onOpenLayer(undefined)} />
      )}
      <ConsoleGate onOpenSetup={() => onOpenSetup()}>
        {(mix, frozen) => (
          <>
            <StripDesk
              main={mix.main}
              size="compact"
              disabled={frozen}
              onWrite={write}
            >
              <StripGroup
                label={t('service.strips')}
                strips={serviceStrips(mix)}
                size="compact"
                disabled={frozen}
                onWrite={write}
              />
            </StripDesk>
          </>
        )}
      </ConsoleGate>
    </div>
  )
}
