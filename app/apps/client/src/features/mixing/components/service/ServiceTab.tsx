import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingSafety } from '../../hooks/useMixingSafety'
import { useMixWriter } from '../../hooks/useMixWriter'
import { serviceStrips } from '../../utils/serviceStrips'
import { ConsoleGate } from '../ConsoleGate'
import { MixingNotice } from '../MixingNotice'
import { StripDesk } from '../strip/StripDesk'

interface ServiceTabProps {
  onOpenSetup: () => void
}

/** Sunday's screen: the strips that matter, each with its fader and mute. */
export function ServiceTab({ onOpenSetup }: ServiceTabProps) {
  const { t } = useTranslation('mixing')
  const write = useMixWriter()
  const { canSetup } = useMixingConsole()
  const { data: safety } = useMixingSafety()
  const needsPreacher = safety !== undefined && safety.preacherChannel === null

  return (
    <ConsoleGate onOpenSetup={onOpenSetup}>
      {(mix, frozen) => (
        <>
          {needsPreacher && (
            <MixingNotice
              testId="mixing-no-preacher"
              action={
                canSetup && (
                  <Button variant="secondary" size="sm" onClick={onOpenSetup}>
                    {t('notice.choosePreacher')}
                  </Button>
                )
              }
            >
              {t('notice.noPreacher')}
            </MixingNotice>
          )}
          <StripDesk
            label={t('service.strips')}
            strips={serviceStrips(mix)}
            main={mix.main}
            disabled={frozen}
            onWrite={write}
          />
        </>
      )}
    </ConsoleGate>
  )
}
