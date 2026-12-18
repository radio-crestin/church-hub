import type { ReactNode } from 'react'

import { useStuckHeaderHeight } from './useStuckHeaderHeight'

interface PageHeaderProps {
  title: string
  description?: string
  /** Buttons on the right: primary, secondary, then an ActionMenu. */
  actions?: ReactNode
  /**
   * Buttons on the description's line, right: the description is cut to that
   * line to leave them room (whole, above them, on a phone).
   */
  descriptionActions?: ReactNode
}

/**
 * The page's title row: the title (and a line under it) left, actions right.
 * The title and the actions share the first 40px line, so every page title
 * sits at the same height whether or not a description follows it. On a
 * phone it stays at the top while the page scrolls under it.
 */
export function PageHeader({
  title,
  description,
  actions,
  descriptionActions,
}: PageHeaderProps) {
  const ref = useStuckHeaderHeight<HTMLElement>()
  return (
    <header
      ref={ref}
      data-testid="page-header"
      className="flex shrink-0 flex-wrap items-start justify-between gap-2 max-lg:sticky max-lg:top-0 max-lg:z-30 max-lg:bg-app"
    >
      <div className="min-h-10 min-w-0 flex-1 basis-48 pt-2">
        <h1 className="truncate text-lg font-semibold text-fg">{title}</h1>
        {descriptionActions ? (
          <div className="mt-1 flex flex-wrap items-center gap-2 md:flex-nowrap">
            {description && (
              <p
                title={description}
                className="min-w-0 basis-full text-sm text-fg-hint md:flex-1 md:basis-auto md:truncate"
              >
                {description}
              </p>
            )}
            <div className="ml-auto flex shrink-0 flex-wrap gap-2">
              {descriptionActions}
            </div>
          </div>
        ) : (
          description && <p className="text-sm text-fg-hint">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex min-h-10 max-w-full shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </header>
  )
}
