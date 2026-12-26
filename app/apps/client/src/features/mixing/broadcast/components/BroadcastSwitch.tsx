import { useTranslation } from 'react-i18next'

import { Switch } from '~/ui/switch/Switch'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcast } from '../hooks/useBroadcast'
import { useBroadcastAction } from '../hooks/useBroadcastAction'

<<<<<<< HEAD
interface BroadcastSwitchProps {
  /** What it switches, when it isn't "Broadcast mix": the mixer's name on its desk. */
  label?: string
}

/** A virtual mixer, on or off: on its desk and in Stream. */
export function BroadcastSwitch({ label }: BroadcastSwitchProps) {
=======
/** The broadcast mix, on or off: on the virtual mixer's desk and in Stream. */
export function BroadcastSwitch() {
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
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
<<<<<<< HEAD
        {label ?? t('broadcast.place.enable')}
=======
        {t('broadcast.place.enable')}
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
      </span>
    </span>
  )
}
