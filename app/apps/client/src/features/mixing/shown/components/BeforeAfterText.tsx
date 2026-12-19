interface BeforeAfterTextProps {
  /** The new value as read. */
  after: string
  /** The old one; nothing when it is the same. */
  before?: string
}

/** "−12.0 dB → −24.0 dB", the old value faint; the new alone when nothing changed. */
export function BeforeAfterText({ after, before }: BeforeAfterTextProps) {
  if (before === undefined || before === after) return <>{after}</>
  return (
    <>
      <span className="text-fg-hint">{before}</span>
      {' → '}
      {after}
    </>
  )
}
