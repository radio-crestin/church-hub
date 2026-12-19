import { useTranslation } from 'react-i18next'

import { EqCurve } from '../../../components/detail/EqCurve'
import { LevelMeter } from '../../../meters/components/LevelMeter'
import { RtaSpectrum } from '../../../meters/components/RtaSpectrum'
import { useMeterWatch } from '../../../meters/hooks/useMeterWatch'
import { formatHz } from '../../acoustics/formatHz'
import { axisPercent } from '../../ringout/axisPercent'
import { micStrip } from '../../ringout/micStrip'
import type { RingOutNotch } from '../../ringout/types'

interface RingSpectrumProps {
  micChannel: number
  notches: RingOutNotch[]
  /** Rings heard in the last step that have no notch yet, Hz. */
  rings?: number[]
  label: string
}

const LEVELS = ['levels'] as const
const noop = () => {}
/** Two rings closer than this share a label, octaves. */
const SAME_RING = 1 / 6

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
  const { i18n } = useTranslation('mixing')
  const strip = micStrip(micChannel)
  useMeterWatch(LEVELS)
  const unnotched = rings.filter((hz) =>
    notches.every((n) => Math.abs(Math.log2(hz / n.hz)) > SAME_RING),
  )
  const marks = [...notches.map((n) => n.hz), ...unnotched].sort(
    (a, b) => a - b,
  )

  return (
    <div className="flex min-w-0 gap-2" data-testid="room-ringout-spectrum">
      <div className="relative min-w-0 flex-1">
        <EqCurve
          bands={notches.map((n) => ({
            type: 'PEQ',
            f: n.hz,
            g: n.gainDb,
            q: n.q,
          }))}
          selected={-1}
          disabled
          onSelect={noop}
          onDrag={noop}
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
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          {marks.map((hz, index) => (
            <span
              key={hz}
              data-testid="room-ringout-mark"
              style={{
                left: `${Math.min(92, Math.max(8, axisPercent(hz)))}%`,
              }}
              // Close rings alternate rows, so their labels never sit on each other.
              className={`absolute -translate-x-1/2 rounded bg-field px-1 text-xs tabular-nums ${
                index % 2 === 0 ? 'top-1' : 'top-6'
              } ${unnotched.includes(hz) ? 'text-fg-hint' : 'text-fg'}`}
            >
              {formatHz(hz, i18n.language)}
            </span>
          ))}
        </div>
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
