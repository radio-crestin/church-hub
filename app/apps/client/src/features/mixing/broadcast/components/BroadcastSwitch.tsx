import { useTranslation } from 'react-i18next'

import { Switch } from '~/ui/switch/Switch'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcast } from '../hooks/useBroadcast'
import { useBroadcastAction } from '../hooks/useBroadcastAction'

interface BroadcastSwitchProps {
  /** Beside the mixer's name in the control bar: that name for a screen reader, and On or Off in sight. */
  mixer?: string
}

/** A virtual mixer, on or off: on its desk and in Stream. */
export function BroadcastSwitch({ mixer }: BroadcastSwitchProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const saved = useBroadcast()
  const enable = useBroadcastAction<{ enabled: boolean }>('broadcast_enable')
  const isOn = saved.data?.live.enabled ?? false
  return (
    <span
      className={`flex min-h-11 shrink-0 items-center md:min-h-8 ${mixer ? 'gap-2' : 'gap-3'}`}
    >
      <Switch
        checked={isOn}
        disabled={!canControl || enable.isPending}
        onCheckedChange={(next) => enable.run({ enabled: next })}
        aria-label={mixer}
        aria-labelledby={mixer ? undefined : 'broadcast-enable-label'}
        data-testid="broadcast-enable"
      />
      <span
        id="broadcast-enable-label"
        className={`text-sm font-medium text-fg ${mixer ? '@max-[36rem]:hidden' : ''}`}
      >
        {mixer
          ? t(isOn ? 'virtual.on' : 'virtual.off')
          : t('broadcast.place.enable')}
      </span>
    </span>
  )
}
