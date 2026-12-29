import { Headphones } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { BarButton } from './BarButton'
import { BarMark } from './BarMark'
import { useSoloIsOn } from '../../hooks/useSoloIsOn'
import { useMonitorModal } from '../../monitor/hooks/useMonitorModal'

/** Listen: the hall, the stream or a monitor in headphones, all in one window. A dot while the mixer's headphones hear a channel alone; that is stopped there too. `inTopBar`: a phone's, an icon alone. */
export function ListenBarButton({ inTopBar = false }: { inTopBar?: boolean }) {
  const { t } = useTranslation('mixing')
  const { isOpen, openMonitor } = useMonitorModal()
  const isSolo = useSoloIsOn()
  const name = t('monitor.title')
  const tooltip = isSolo ? t('monitor.soloIsOn') : t('monitor.intro')
  const mark = isSolo && (
    <BarMark className="bg-primary" testId="mixing-solo-mark" />
  )
  if (inTopBar)
    return (
      <HeaderIconButton
        label={isSolo ? `${name} · ${tooltip}` : name}
        onClick={openMonitor}
        data-testid="mixing-open-listen"
      >
        <span className="relative">
          <Headphones strokeWidth={1.5} className="h-5 w-5" />
          {mark}
        </span>
      </HeaderIconButton>
    )
  return (
    <BarButton
      icon={Headphones}
      tooltip={tooltip}
      description={isSolo ? tooltip : undefined}
      pressed={isOpen}
      onClick={openMonitor}
      testId="mixing-open-listen"
    >
      <span className="relative">
        {name}
        {mark}
      </span>
    </BarButton>
  )
}
