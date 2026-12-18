interface AttentionDotProps {
  testId: string
  /** Where on its icon's corner: inside a 32px button by default. */
  className?: string
}

/**
 * Something there waits for the person (an agent's question): a primary dot
 * on an icon's corner, like the notifications bell's. Read out by the label
 * of what carries it, not by the dot.
 */
export function AttentionDot({
  testId,
  className = 'top-1 right-1',
}: AttentionDotProps) {
  return (
    <span
      aria-hidden
      data-testid={testId}
      className={`pointer-events-none absolute h-2 w-2 rounded-full bg-primary ring-2 ring-panel ${className}`}
    />
  )
}
