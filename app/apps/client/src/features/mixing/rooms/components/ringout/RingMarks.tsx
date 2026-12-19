import { useTranslation } from 'react-i18next'

import { formatHz } from '../../acoustics/formatHz'
import { axisPercent } from '../../ringout/axisPercent'
import type { RingOutNotch } from '../../ringout/types'

interface RingMarksProps {
  notches: RingOutNotch[]
  /** Rings heard that have no notch yet, Hz. */
  rings: number[]
}

/** Two rings closer than this share a label, octaves. */
const SAME_RING = 1 / 6

/** Each ring named by its frequency over the EQ curve's axis: notched ones in the text colour, the rest faint. */
export function RingMarks({ notches, rings }: RingMarksProps) {
  const { i18n } = useTranslation('mixing')
  const unnotched = rings.filter((hz) =>
    notches.every((n) => Math.abs(Math.log2(hz / n.hz)) > SAME_RING),
  )
  const marks = [...notches.map((n) => n.hz), ...unnotched].sort(
    (a, b) => a - b,
  )
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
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
  )
}
