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
  /** A DCA's member strips: its meter is their loudest, with no clip light of its own. */
  members?: readonly string[]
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
  members,
}: StripMetersProps) {
  const { t } = useTranslation('mixing')
  const levelInfo = useInfo(t('meters.levelInfo', { name }))
  const reductionInfo = useInfo(t('meters.reductionInfo', { name }))
  return (
    <div className="flex shrink-0 flex-col gap-1 py-3">
      {members ? (
        <span aria-hidden="true" className="h-1.5 shrink-0" />
      ) : (
        <ClipLight stripId={stripId} name={name} />
      )}
      <div className="flex min-h-0 flex-1 gap-0.5">
        <div {...levelInfo} className="flex">
          <LevelMeter
            stripId={stripId}
            stereo={stereo}
            members={members}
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
