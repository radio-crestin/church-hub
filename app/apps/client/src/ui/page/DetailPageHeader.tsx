import type { ReactNode } from 'react'

import { PageHeaderExtras } from './PageHeaderExtras'
import { useStuckHeaderHeight } from './useStuckHeaderHeight'
import { PhoneMenuButton } from '../layout/phone-menu-button'

interface DetailPageHeaderProps {
  /** The way back, a `BackButton`; none at the top of a page's own levels. */
  back?: ReactNode
  /** What is open: a song's title, a Bible book and chapter. */
  title: string
  /** Small facts after the title: a song's category, times shown, key. */
  meta?: ReactNode
  /** Buttons on the right: in-service actions, the ⋯ menu, then the primary. */
  actions?: ReactNode
}

/**
 * The top bar of a page that shows one thing (a song, a Bible chapter): the
 * phone's menu button, the way back, the title and its facts on the left, the
 * actions on the right (under them on a phone). The song page and the Bible
 * share it, so moving between them nothing in the bar moves. Below a large
 * screen it stays at the top while the page scrolls under it: it covers the
 * scrolling area's top padding too, so stuck or not it sits at the same height.
 */
export function DetailPageHeader({
  back,
  title,
  meta,
  actions,
}: DetailPageHeaderProps) {
  const ref = useStuckHeaderHeight<HTMLElement>()
  return (
    <header
      ref={ref}
      data-testid="page-header"
      className="flex shrink-0 flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between lg:pb-4 max-lg:sticky max-lg:top-0 max-lg:z-30 max-lg:-mt-3 max-lg:bg-app max-lg:pt-3"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1 md:flex-row md:items-center md:gap-3 lg:gap-4">
        <div className="flex min-w-0 items-center gap-2 lg:gap-4">
          <PhoneMenuButton />
          {back}
          <h1
            data-testid="page-title"
            className="truncate text-base font-semibold text-fg"
          >
            {title}
          </h1>
        </div>
        {meta && (
          <div className="flex flex-wrap items-center gap-1.5 pl-1 md:pl-0">
            {meta}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:justify-end empty:hidden">
        <PageHeaderExtras />
        {actions}
      </div>
    </header>
  )
}
