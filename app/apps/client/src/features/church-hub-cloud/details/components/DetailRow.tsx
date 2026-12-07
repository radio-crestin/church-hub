import type { ReactNode } from 'react'

/** One fact of the details: its name beside its value, a phone too, so the list stays short. */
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
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-sm text-fg-hint">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-fg" data-testid={testId}>
        {children}
      </dd>
    </div>
  )
}
