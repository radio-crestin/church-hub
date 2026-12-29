import { CircleSlash } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '~/ui/page'
import { useMixingConsole } from '../hooks/useMixingConsole'

/** What Mixer can do on another mixer, but not on the connected one yet: said in one line in its place. */
export function NotOnMixer({
  feature,
}: {
  feature: 'hostFx' | 'roomMeasurement' | 'consoleSetup'
}) {
  const { t } = useTranslation('mixing')
  const { status } = useMixingConsole()
  return (
    <EmptyState
      icon={CircleSlash}
      title={t(`plan.conflict.notOnMixer.${feature}`, {
        mixer: status?.console?.model ?? status?.console?.name ?? '',
      })}
      panel
      testId={`mixing-not-on-mixer-${feature}`}
    />
  )
}
