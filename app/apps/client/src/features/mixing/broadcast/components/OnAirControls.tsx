import { LifeBuoy, type LucideIcon, SlidersVertical } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastSaved, BroadcastStatus, OnAir } from '../types'

const LEGS = [
  { id: 'mix', Icon: SlidersVertical },
  { id: 'backup', Icon: LifeBuoy },
] satisfies { id: OnAir; Icon: LucideIcon }[]

interface OnAirControlsProps {
  saved: BroadcastSaved
  status: BroadcastStatus
}

/** What the stream hears, the mix or the backup: the on-air one ringed in the projector's red, never a "Live" label, the other one a tap away. */
export function OnAirControls({ saved, status }: OnAirControlsProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const onAir = useBroadcastAction<{ onAir: OnAir }>('broadcast_on_air')
  const leg = status.output?.leg ?? saved.live.onAir
  return (
    <div
      role="radiogroup"
      aria-label={t('broadcast.onAir.title')}
      data-testid="broadcast-onair"
      className="flex shrink-0 gap-1 rounded-lg border border-line bg-panel p-px max-md:p-0.5"
    >
      {LEGS.map(({ id, Icon }) => {
        const on = leg === id
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={!canControl || onAir.isPending}
            onClick={() => !on && onAir.run({ onAir: id })}
            data-testid={`broadcast-onair-leg-${id}`}
            className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm @max-[36rem]:px-2 font-medium focus:outline-none focus-visible:ring-1 focus-visible:ring-focus touch:min-h-11 disabled:cursor-not-allowed ${
              on
                ? 'bg-panel text-fg ring-2 ring-live ring-inset'
                : 'text-fg-label hover:bg-hover hover:text-fg'
            }`}
          >
            <Icon
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-4 w-4 @max-[36rem]:hidden"
            />
            {t(`broadcast.onAir.${id}`)}
          </button>
        )
      })}
    </div>
  )
}
