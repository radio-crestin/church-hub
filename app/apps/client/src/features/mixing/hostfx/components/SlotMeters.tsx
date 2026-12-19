import { useTranslation } from 'react-i18next'

import { ClipLight } from '../../meters/components/ClipLight'
import { LevelMeter } from '../../meters/components/LevelMeter'
import { meterId } from '../utils/meterId'

interface SlotMetersProps {
  slotId: string
  name: string
}

/** What goes into a slot and what comes out, as two thin console meters, each with its clip light. */
export function SlotMeters({ slotId, name }: SlotMetersProps) {
  const { t } = useTranslation('mixing')
  return (
    <div
      className="flex shrink-0 gap-1 self-stretch max-sm:hidden"
      data-testid={`hostfx-meters-${slotId}`}
    >
      {(['in', 'out'] as const).map((side) => (
        <div key={side} className="flex w-1.5 flex-col gap-1">
          <ClipLight
            stripId={meterId(slotId, side)}
            name={t(`hostFx.meters.${side}`, { name })}
          />
          <LevelMeter
            stripId={meterId(slotId, side)}
            className="min-h-16 w-full flex-1"
          />
        </div>
      ))}
    </div>
  )
}
