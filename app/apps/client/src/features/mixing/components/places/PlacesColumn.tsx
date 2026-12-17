import type { ReactNode } from 'react'

/** A view's places one under another, from the left edge, as wide as reads well. */
export function PlacesColumn({
  children,
  testId,
}: {
  children: ReactNode
  testId: string
}) {
  return (
    <div
      data-testid={testId}
      className="flex w-full max-w-4xl flex-col gap-3 lg:overflow-y-auto lg:pr-1 scrollbar-thin"
    >
      {children}
    </div>
  )
}
