import type { ReactNode } from 'react'

/** One fact of the details: its name, then its value (side by side from sm up). */
export function DetailRow({
  label,
  children,
  testId,
}: {
  label: string
  children: ReactNode
  testId?: string
}) {
  return (
    <div className="grid gap-0.5 py-2.5 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <dt className="text-xs text-fg-hint sm:text-sm">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-fg" data-testid={testId}>
        {children}
      </dd>
    </div>
  )
}
