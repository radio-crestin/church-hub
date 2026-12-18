/** A measurement-mic position: a circle crossed by a slash, filled when it is the primary one. */
export function MicSymbol({
  unit,
  primary,
}: {
  unit: number
  primary: boolean
}) {
  const r = unit * 0.75
  return (
    <g strokeWidth={unit * 0.18} className="stroke-fg">
      <circle r={r} className={primary ? 'fill-fg-hint' : 'fill-panel'} />
      <line x1={-r * 0.7} y1={r * 0.7} x2={r * 0.7} y2={-r * 0.7} />
    </g>
  )
}
