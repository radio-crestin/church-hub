import { RingMarks } from './RingMarks'
import { EqCurve } from '../../../components/detail/EqCurve'
import { LevelMeter } from '../../../meters/components/LevelMeter'
import { RtaSpectrum } from '../../../meters/components/RtaSpectrum'
import { useMeterWatch } from '../../../meters/hooks/useMeterWatch'
import { micStrip } from '../../ringout/micStrip'
import { notchBands } from '../../ringout/notchBands'
import type { RingOutNotch } from '../../ringout/types'

interface RingSpectrumProps {
  micChannel: number
  notches: RingOutNotch[]
  /** Rings heard in the last step that have no notch yet, Hz. */
  rings?: number[]
  label: string
}

const LEVELS = ['levels'] as const

/**
 * What the mic hears, live, under the notches put in so far (a read-only EQ
 * curve), each ring named by its frequency, and the mic's meter beside it.
 */
export function RingSpectrum({
  micChannel,
  notches,
  rings = [],
  label,
}: RingSpectrumProps) {
  const strip = micStrip(micChannel)
  useMeterWatch(LEVELS)

  return (
    <div className="flex min-w-0 gap-2" data-testid="room-ringout-spectrum">
      <div className="relative min-w-0 flex-1">
        <EqCurve
          bands={notchBands(notches)}
          label={label}
          underlay={
            <RtaSpectrum
              variant="underlay"
              source={strip}
              testId="room-ringout-rta"
              className="absolute inset-0 h-full w-full"
            />
          }
        />
        <RingMarks notches={notches} rings={rings} />
      </div>
      <div className="relative w-1.5 shrink-0">
        <LevelMeter
          stripId={strip}
          className="absolute inset-0 h-full w-full"
        />
      </div>
    </div>
  )
}
