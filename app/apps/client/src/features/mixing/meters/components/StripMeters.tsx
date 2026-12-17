import { useTranslation } from 'react-i18next'

import { ClipLight } from './ClipLight'
import { GainReductionMeter } from './GainReductionMeter'
import { LevelMeter } from './LevelMeter'
import { useInfo } from '../../hooks/useInfoLine'

interface StripMetersProps {
  stripId: string
  name: string
  stereo?: boolean
  /** Standard and tall strips show the gain reduction beside the level. */
  showsReduction?: boolean
}

/**
 * A strip's meters beside its fader: the clip light on top, the level (with
 * its peak tick) and, from the standard size up, the gain reduction.
 */
export function StripMeters({
  stripId,
  name,
  stereo,
  showsReduction,
}: StripMetersProps) {
  const { t } = useTranslation('mixing')
  const levelInfo = useInfo(t('meters.levelInfo', { name }))
  const reductionInfo = useInfo(t('meters.reductionInfo', { name }))
  return (
    <div className="flex shrink-0 flex-col gap-1 py-3">
      <ClipLight stripId={stripId} name={name} />
      <div className="flex min-h-0 flex-1 gap-0.5">
        <div {...levelInfo} className="flex">
          <LevelMeter
            stripId={stripId}
            stereo={stereo}
            className={stereo ? 'h-full w-[9px]' : 'h-full w-1.5'}
          />
        </div>
        {showsReduction && (
          <div {...reductionInfo} className="flex">
            <GainReductionMeter stripId={stripId} className="h-full w-1" />
          </div>
        )}
      </div>
    </div>
  )
}
