import { useTranslation } from 'react-i18next'

import type { ConsoleMeterDef } from './consoleMeterGroups'
import { useInfo } from '../../hooks/useInfoLine'
import { ClipLight } from '../../meters/components/ClipLight'
import { GainReductionMeter } from '../../meters/components/GainReductionMeter'
import { LevelMeter } from '../../meters/components/LevelMeter'

interface ConsoleMeterProps {
  meter: ConsoleMeterDef
  /** Its full name, for the info line and screen readers ("Inputs 3"). */
  name: string
}

/** One of the console's other meters: the clip light, a thin bar and its label under it. */
export function ConsoleMeter({ meter, name }: ConsoleMeterProps) {
  const { t } = useTranslation('mixing')
  const info = useInfo(
    meter.reduction
      ? t('routingFx.meters.automixInfo', { name })
      : t('meters.levelInfo', { name }),
  )
  return (
    <li
      {...info}
      aria-label={name}
      data-testid={`mixing-console-meter-${meter.id}`}
      className="flex min-w-7 max-w-16 shrink-0 flex-col items-center gap-1"
    >
      {meter.reduction ? (
        <span aria-hidden="true" className="h-1.5 w-full" />
      ) : (
        <ClipLight stripId={meter.id} name={name} />
      )}
      {meter.reduction ? (
        <GainReductionMeter
          stripId={meter.id}
          device="automix"
          className="h-24 w-1.5"
        />
      ) : (
        <LevelMeter
          stripId={meter.id}
          stereo={meter.stereo}
          className={meter.stereo ? 'h-24 w-[9px]' : 'h-24 w-1.5'}
        />
      )}
      <span className="max-w-full truncate text-xs tabular-nums text-fg-hint">
        {meter.label}
      </span>
    </li>
  )
}
