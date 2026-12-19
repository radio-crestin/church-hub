interface ReductionBarProps {
  /** How far it turns a 0 dB peak down, dB. */
  db: number
  /** The same before the change: its place is marked. */
  before?: number
}

/** The meter's range, dB: the console's gain reduction meters reach 30 dB. */
const RANGE = 30
const part = (db: number) =>
  `${(Math.min(RANGE, Math.max(0, db)) / RANGE) * 100}%`

/** Gain reduction as the console's meter draws it, red from the top down, for a 0 dB peak. */
export function ReductionBar({ db, before }: ReductionBarProps) {
  return (
    <div
      aria-hidden="true"
      data-testid="shown-reduction"
      className="relative h-28 w-1.5 shrink-0 overflow-hidden rounded-sm bg-field"
    >
      <span
        className="absolute inset-x-0 top-0 bg-clip"
        style={{ height: part(db) }}
      />
      {before !== undefined && before !== db && (
        <span
          className="absolute inset-x-0 h-px bg-fg-hint"
          style={{ top: part(before) }}
        />
      )}
    </div>
  )
}
