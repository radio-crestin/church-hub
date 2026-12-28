interface BarMarkProps {
  /** Its colour. */
  className: string
  testId: string
}

/** A dot at the corner of a name in the control bar (its parent is `relative`): it takes no width, so the bar never moves for it. */
export function BarMark({ className, testId }: BarMarkProps) {
  return (
    <span
      aria-hidden="true"
      data-testid={testId}
      className={`absolute -top-0.5 -right-1.5 h-1.5 w-1.5 rounded-full ${className}`}
    />
  )
}
