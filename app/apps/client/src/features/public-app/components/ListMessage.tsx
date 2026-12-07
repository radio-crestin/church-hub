/** A list's empty, loading-failed or hint line. */
export function ListMessage({
  children,
  testId,
}: {
  children: React.ReactNode
  testId?: string
}) {
  return (
    <p className="py-8 text-center text-sm text-fg-hint" data-testid={testId}>
      {children}
    </p>
  )
}
