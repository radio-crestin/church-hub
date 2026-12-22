import type { ReactNode } from 'react'

/** A view's places one under another, as wide as the pane. */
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
      className="flex w-full flex-1 flex-col gap-3 lg:overflow-y-auto lg:pr-1 scrollbar-thin"
    >
      {children}
    </div>
  )
}
