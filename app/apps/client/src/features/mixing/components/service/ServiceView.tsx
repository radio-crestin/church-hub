import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingSafety } from '../../hooks/useMixingSafety'
import { useMixWriter } from '../../hooks/useMixWriter'
import type { LayerRef, SetupSection } from '../../types'
import { serviceStrips } from '../../utils/serviceStrips'
import { ConsoleGate } from '../ConsoleGate'
import { MixingNotice } from '../MixingNotice'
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
  const { canSetup } = useMixingConsole()
  const { data: safety } = useMixingSafety()
  const needsPreacher = safety !== undefined && safety.preacherChannel === null

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto scrollbar-thin">
      <MixingStateBar onOpenLayer={onOpenLayer} />
      {layer && (
        <MixEditor layer={layer} onClose={() => onOpenLayer(undefined)} />
      )}
      <ConsoleGate onOpenSetup={() => onOpenSetup()}>
        {(mix, frozen) => (
          <>
            {needsPreacher && (
              <MixingNotice
                testId="mixing-no-preacher"
                action={
                  canSetup && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenSetup('safety')}
                      className="pointer-coarse:h-11"
                    >
                      {t('notice.choosePreacher')}
                    </Button>
                  )
                }
              >
                {t('notice.noPreacher')}
              </MixingNotice>
            )}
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
