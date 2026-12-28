import type { ReactNode } from 'react'

/** In the message's place, while there is none to share: why, and what to do. */
export function PlayerStep({
  children,
  actions,
}: {
  children: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex min-h-full flex-col justify-center gap-2 text-sm text-fg-label">
      <div>{children}</div>
      {actions && (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  )
}
