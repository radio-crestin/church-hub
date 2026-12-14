import type { ReactNode } from 'react'

import { PageHeaderExtras } from './PageHeaderExtras'
import { useStuckHeaderHeight } from './useStuckHeaderHeight'
import { PhoneMenuButton } from '../layout/phone-menu-button'

interface PageHeaderProps {
  title: string
  description?: string
  /** Buttons on the right: primary, secondary, then an ActionMenu (after
   *  the app's own controls, PageHeaderExtras). */
  actions?: ReactNode
}

/**
 * The page's title row: the title (and a line under it) left, actions right.
 * The title and the actions share the first 40px line, so every page title
 * sits at the same height whether or not a description follows it. On a
 * phone it stays at the top while the page scrolls under it, the menu button
 * at its left.
 */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  const ref = useStuckHeaderHeight<HTMLElement>()
  return (
    <header
      ref={ref}
      data-testid="page-header"
      className="flex shrink-0 flex-wrap items-start justify-between gap-2 max-lg:sticky max-lg:top-0 max-lg:z-30 max-lg:bg-app"
    >
      <PhoneMenuButton />
      <div className="min-h-10 min-w-0 flex-1 basis-48 pt-2">
        <h1 className="truncate text-lg font-semibold text-fg">{title}</h1>
        {description && <p className="text-sm text-fg-hint">{description}</p>}
      </div>
      <div className="flex min-h-10 max-w-full shrink-0 flex-wrap items-center gap-2 empty:hidden">
        <PageHeaderExtras />
        {actions}
      </div>
    </header>
  )
}
