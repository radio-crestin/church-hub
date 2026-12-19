interface DiagramTextProps {
  x: number
  y: number
  anchor?: 'start' | 'middle' | 'end'
  children: string
}

/** A label in a diagram, with a halo of the field so lines never cross it. */
export function DiagramText({
  x,
  y,
  anchor = 'start',
  children,
}: DiagramTextProps) {
  return (
    <text
      x={x.toFixed(1)}
      y={y.toFixed(1)}
      textAnchor={anchor}
      fontSize="11"
      strokeWidth="3"
      strokeLinejoin="round"
      className="fill-fg-label stroke-field tabular-nums [paint-order:stroke]"
    >
      {children}
    </text>
  )
}
