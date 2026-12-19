interface TransferCurveProps {
  /** The output level for an input level, in dB. */
  output: (input: number) => number
  /** The curve it replaces: drawn dashed behind (a shown compressor's or gate's before). */
  before?: (input: number) => number
  /** Where the threshold was. */
  beforeThreshold?: number
  /** The lowest level drawn (-60 for a compressor, -80 for a gate); the top is 0 dB. */
  floor: number
  threshold: number
  /** What it shows, for screen readers. */
  label: string
  testId?: string
}

const SIZE = 120
const STEPS = 60

/**
 * A gate's or compressor's transfer curve, in greys: input level across,
 * output level up, the unity diagonal for reference and the threshold marked.
 */
export function TransferCurve({
  output,
  before,
  beforeThreshold,
  floor,
  threshold,
  label,
  testId,
}: TransferCurveProps) {
  const toX = (db: number) => ((db - floor) / -floor) * SIZE
  const toY = (db: number) =>
    SIZE - ((Math.min(0, Math.max(floor, db)) - floor) / -floor) * SIZE
  const pointsOf = (curve: (input: number) => number) =>
    Array.from({ length: STEPS + 1 }, (_, i) => {
      const input = floor + (-floor * i) / STEPS
      return `${toX(input).toFixed(1)},${toY(curve(input)).toFixed(1)}`
    }).join(' ')
  const grid = [0.25, 0.5, 0.75].map((part) => part * SIZE)
  const thresholdX = toX(threshold)

  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label={label}
      data-testid={testId}
      className="h-28 w-28 shrink-0 rounded-lg bg-field"
    >
      {grid.map((at) => (
        <g key={at} className="stroke-line" strokeWidth="1">
          <line x1={at} x2={at} y1={0} y2={SIZE} />
          <line x1={0} x2={SIZE} y1={at} y2={at} />
        </g>
      ))}
      <line
        x1={0}
        y1={SIZE}
        x2={SIZE}
        y2={0}
        strokeDasharray="3 3"
        strokeWidth="1"
        className="stroke-line-strong"
      />
      <line
        x1={thresholdX}
        x2={thresholdX}
        y1={0}
        y2={SIZE}
        strokeDasharray="2 3"
        strokeWidth="1"
        className="stroke-fg-hint"
      />
      {before && (
        <polyline
          points={pointsOf(before)}
          fill="none"
          strokeWidth="1.5"
          strokeDasharray="4 3"
          strokeLinejoin="round"
          className="stroke-fg-hint"
          data-testid="mixing-transfer-before"
        />
      )}
      {beforeThreshold !== undefined && beforeThreshold !== threshold && (
        <line
          x1={toX(beforeThreshold)}
          x2={toX(beforeThreshold)}
          y1={0}
          y2={SIZE}
          strokeDasharray="1 4"
          strokeWidth="1"
          className="stroke-line-strong"
        />
      )}
      <polyline
        points={pointsOf(output)}
        fill="none"
        strokeWidth="1.5"
        strokeLinejoin="round"
        className="stroke-fg"
      />
    </svg>
  )
}
