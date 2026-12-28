import { useTranslation } from 'react-i18next'

import { ProfileMenu } from './ProfileMenu'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastSaved, BroadcastStatus, OnAir } from '../types'

const LEGS: OnAir[] = ['mix', 'backup']

interface OnAirControlsProps {
  saved: BroadcastSaved
  status: BroadcastStatus
}

/**
 * What the stream hears: the mix or the backup (the on-air one ringed in the projector's red, never a "Live" label,
 * the other one a tap away), and the profile with why it is on. In the control bar; on a phone, on the desk.
 */
export function OnAirControls({ saved, status }: OnAirControlsProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const onAir = useBroadcastAction<{ onAir: OnAir }>('broadcast_on_air')
  const leg = status.output?.leg ?? saved.live.onAir
  return (
    <div
      data-testid="broadcast-onair"
      className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1"
    >
      <div
        role="radiogroup"
        aria-label={t('broadcast.onAir.title')}
        className="flex gap-1 rounded-lg bg-field p-0.5 max-md:p-1"
      >
        {LEGS.map((id) => {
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
              className={`h-7 rounded-md px-2.5 text-sm font-medium focus:outline-none focus-visible:ring-1 focus-visible:ring-focus touch:min-h-11 disabled:cursor-not-allowed ${
                on
                  ? 'bg-panel text-fg ring-2 ring-live ring-inset'
                  : 'text-fg-label hover:bg-hover hover:text-fg'
              }`}
            >
              {t(`broadcast.onAir.${id}`)}
            </button>
          )
        })}
      </div>
      <ProfileMenu saved={saved} status={status} />
    </div>
  )
}
