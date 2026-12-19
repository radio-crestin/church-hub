import { useMeterValue } from '../../meters/hooks/useMeterValue'
import { dbText } from '../utils/dbText'

interface LufsReadoutProps {
  /** Momentary, short-term or integrated. */
  meter: 'm' | 's' | 'i'
  label: string
  target: number
}

/** A loudness as read, in LUFS, with how far it is from the target; orange when more than 3 LU off. */
export function LufsReadout({ meter, label, target }: LufsReadoutProps) {
  const value = useMeterValue(`broadcast:lufs:${meter}`)
  const off = value !== null && value > -70 && Math.abs(value - target) > 3
  return (
    <span
      className="flex items-baseline gap-1.5"
      data-testid={`broadcast-lufs-${meter}`}
    >
      <span className="text-fg-hint">{label}</span>
      <span
        className={`font-semibold tabular-nums ${off ? 'text-warning' : 'text-fg'}`}
      >
        {dbText(value)}
      </span>
      <span className="text-xs text-fg-hint">LUFS</span>
    </span>
  )
}
