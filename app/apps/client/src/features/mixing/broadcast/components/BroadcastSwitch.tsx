import { useTranslation } from 'react-i18next'

import { Switch } from '~/ui/switch/Switch'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcast } from '../hooks/useBroadcast'
import { useBroadcastAction } from '../hooks/useBroadcastAction'

/** The broadcast mix, on or off: on the virtual mixer's desk and in Stream. */
export function BroadcastSwitch() {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const saved = useBroadcast()
  const enable = useBroadcastAction<{ enabled: boolean }>('broadcast_enable')
  return (
    <span className="flex min-h-11 items-center gap-3 md:min-h-8">
      <Switch
        checked={saved.data?.live.enabled ?? false}
        disabled={!canControl || enable.isPending}
        onCheckedChange={(next) => enable.run({ enabled: next })}
        aria-labelledby="broadcast-enable-label"
        data-testid="broadcast-enable"
      />
      <span id="broadcast-enable-label" className="text-sm font-medium text-fg">
        {t('broadcast.place.enable')}
      </span>
    </span>
  )
}
