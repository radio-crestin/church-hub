interface OverrideDotProps {
  /** Said to screen readers: "Changed in Sermon". */
  label: string
  testId?: string
}

/** A small grey dot beside a value the edited scene or song changes. */
export function OverrideDot({ label, testId }: OverrideDotProps) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-testid={testId}
      className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-fg-label"
    />
  )
}
