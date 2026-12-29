import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useClearSolo } from '../../hooks/useClearSolo'
import { useListen } from '../../hooks/useListen'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useSoloIsOn } from '../../hooks/useSoloIsOn'
import { allStrips } from '../../utils/allStrips'

/** While the mixer's own headphones hear only what is on Listen there: what that is, and Stop, for every solo at once. */
export function MonitorOnMixer() {
  const { t } = useTranslation('mixing')
  const isOn = useSoloIsOn()
  const heard = useListen().data?.strip
  const { mix, canControl } = useMixingConsole()
  const clear = useClearSolo()
  if (!isOn) return null
  const strip = mix && allStrips(mix).find(({ id }) => id === heard)
  return (
    <div
      role="status"
      data-testid="monitor-on-mixer"
      className="flex items-center gap-3 rounded-xl border border-line bg-panel py-1.5 pr-1.5 pl-3.5 text-sm text-fg"
    >
      <p className="min-w-0 flex-1">
        {strip
          ? t('monitor.onMixer', { name: strip.name || strip.id })
          : t('monitor.onMixerSome')}
      </p>
      <Button
        variant="secondary"
        size="sm"
        disabled={!canControl || clear.isPending}
        onClick={() => clear.mutate()}
        data-testid="mixing-clear-solo"
      >
        {t('monitor.stop')}
      </Button>
    </div>
  )
}
