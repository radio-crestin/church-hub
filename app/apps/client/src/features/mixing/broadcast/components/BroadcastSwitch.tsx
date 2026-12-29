import { useTranslation } from 'react-i18next'

import { Switch } from '~/ui/switch/Switch'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcast } from '../hooks/useBroadcast'
import { useBroadcastAction } from '../hooks/useBroadcastAction'

interface BroadcastSwitchProps {
  /** The mixer's name, for a screen reader; in sight it says On or Off. */
  name: string | undefined
  /** On in the list of mixers, known before its own state is read. */
  isListedOn: boolean | undefined
}

/** A virtual mixer, on or off, over its faders. */
export function BroadcastSwitch({ name, isListedOn }: BroadcastSwitchProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const saved = useBroadcast()
  const enable = useBroadcastAction<{ enabled: boolean }>('broadcast_enable')
  const isOn = saved.data?.live.enabled ?? isListedOn ?? false
  return (
    <span className="mr-1 flex min-h-11 shrink-0 items-center gap-2 md:min-h-8 @max-[36rem]:mr-0 @max-[36rem]:gap-1.5">
      <Switch
        checked={isOn}
        disabled={!canControl || enable.isPending}
        onCheckedChange={(next) => enable.run({ enabled: next })}
        aria-label={name}
        data-testid="broadcast-enable"
      />
      <span className="text-sm font-medium text-fg">
        {t(isOn ? 'virtual.on' : 'virtual.off')}
      </span>
    </span>
  )
}
