import { useChangeText } from '../../hooks/useChangeText'
import type { MixChange, MixState } from '../../types'

interface SingleChangeLineProps {
  change: MixChange
  resets: number
  mix: MixState | undefined
}

/** One change on one line: "Kick · Fader −3.0 → −5.0 dB". */
export function SingleChangeLine({
  change,
  resets,
  mix,
}: SingleChangeLineProps) {
  const { name, param, values, notes } = useChangeText(change, resets, mix)
  return (
    <>
      {name}
      <span className="text-fg-hint">
        {' · '}
        {param}
      </span>{' '}
      <span className="tabular-nums text-fg-label">{values}</span>
      {notes.map((note) => (
        <span key={note} className="text-fg-hint">
          {` · ${note}`}
        </span>
      ))}
    </>
  )
}
