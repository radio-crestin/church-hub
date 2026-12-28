import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { BroadcastSwitch } from './BroadcastSwitch'
import { BarButton } from '../../components/workspace/BarButton'
import { useMixingConsole } from '../../hooks/useMixingConsole'

export type VirtualMixerDialog = 'inputs' | 'output' | 'profiles'

interface VirtualMixerControlsProps {
  mixerId: string | undefined
  name: string | undefined
  onOpen: (dialog: VirtualMixerDialog) => void
  /** What is on air (OnAirControls), shown while the mixer plays. */
  onAir?: ReactNode
  playsNow: boolean
}

/** A virtual mixer's own controls, in the control bar beside its name: on or off, what it is made of, and the way to its page in Settings. On a phone the row scrolls sideways. */
export function VirtualMixerControls({
  mixerId,
  name,
  onOpen,
  onAir,
  playsNow,
}: VirtualMixerControlsProps) {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const { canControl } = useMixingConsole()
  return (
    <div
      role="group"
      aria-label={name}
      data-bar-part="tabs"
      data-testid="virtual-mixer-controls"
      className="flex max-w-full shrink-0 items-center gap-x-0.5 gap-y-1 md:flex-wrap max-md:w-full max-md:overflow-x-auto max-md:pl-2 max-md:[scrollbar-width:none]"
    >
      <span className="mr-2 flex shrink-0 max-md:mr-1">
        <BroadcastSwitch mixer={name} />
      </span>
      {canControl && (
        <BarButton
          tooltip={t('virtual.controls.inputs')}
          onClick={() => onOpen('inputs')}
          testId="virtual-add-inputs-open"
        >
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('virtual.add.open')}
        </BarButton>
      )}
      <BarButton
        tooltip={t('virtual.controls.output')}
        onClick={() => onOpen('output')}
        testId="broadcast-open-output"
      >
        {t('broadcast.output.title')}
      </BarButton>
      <BarButton
        tooltip={t('virtual.controls.profiles')}
        onClick={() => onOpen('profiles')}
        testId="broadcast-open-profiles"
      >
        {t('broadcast.profiles.title')}
      </BarButton>
      {mixerId && (
        <BarButton
          tooltip={t('virtual.controls.settings')}
          onClick={() =>
            void navigate({
              to: '/settings/mixing/devices/$mixerId',
              params: { mixerId },
            })
          }
          testId="virtual-mixer-open-settings"
        >
          {t('virtual.settings.title')}
        </BarButton>
      )}
      {onAir && (
        // Its room is kept while the mixer is off: the switch stays under the pointer that pressed it.
        <div className={`flex items-center ${playsNow ? '' : 'invisible'}`}>
          <span aria-hidden="true" className="mx-2 h-5 w-px bg-line" />
          {onAir}
        </div>
      )}
    </div>
  )
}
