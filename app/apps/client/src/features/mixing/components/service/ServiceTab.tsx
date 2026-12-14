import { useTranslation } from 'react-i18next'

import { useMixWriter } from '../../hooks/useMixWriter'
import { serviceStrips } from '../../utils/serviceStrips'
import { ConsoleGate } from '../ConsoleGate'
import { StripDesk } from '../strip/StripDesk'

interface ServiceTabProps {
  onOpenSetup: () => void
}

/** Sunday's screen: the strips that matter, each with its fader and mute. */
export function ServiceTab({ onOpenSetup }: ServiceTabProps) {
  const { t } = useTranslation('mixing')
  const write = useMixWriter()

  return (
    <ConsoleGate onOpenSetup={onOpenSetup}>
      {(mix, frozen) => (
        <StripDesk
          label={t('service.strips')}
          strips={serviceStrips(mix)}
          main={mix.main}
          disabled={frozen}
          onWrite={write}
        />
      )}
    </ConsoleGate>
  )
}
