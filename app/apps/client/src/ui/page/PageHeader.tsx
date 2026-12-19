import { type ReactNode, useContext } from 'react'

import { PageShellContext } from './PageShellContext'
import { usePageHeaderMount } from './usePageHeaderMount'
import { useStuckHeaderHeight } from './useStuckHeaderHeight'
import { PhoneMenuButton } from '../layout/phone-menu-button'

interface PageHeaderProps {
  /** The page's name; a page that renames in place passes its rename control. */
  title: ReactNode
  /**
   * The way back, a `BackButton`: to the list a song or a chapter was opened
   * from, to the page above a settings page. None at the top of a page.
   */
  back?: ReactNode
  /** Small facts after the title: a song's category, times shown, key. */
  meta?: ReactNode
  /** Buttons on the right: in-service actions, the ⋯ menu, then the primary. */
  actions?: ReactNode
  /**
   * On a phone, the actions on their own line under the title however few
   * they are, each at least 48px with a 20px icon, easy to hit with a thumb:
   * for the song and the Bible, whose actions come and go as they are used,
   * so their content starts at one height and never jumps.
   */
  actionsBelowOnPhone?: boolean
}

/** The row a phone gives the actions under the title, and their size. */
const PHONE_ACTION_ROW =
  'max-sm:w-full max-sm:justify-end max-sm:gap-1.5 max-sm:[&_button]:min-h-12 max-sm:[&_button]:min-w-12 max-sm:[&_button_svg]:size-5'

/**
 * Every page's top bar, the same on all of them: the phone's menu button, the
 * way back, the title and its facts on the left, the actions on the right
 * (on a phone, beside the title while they take under two fifths of the row,
 * else under it, or always under it with `actionsBelowOnPhone`). Below a
 * large screen it stays at the top while the page scrolls under it, covering
 * the scrolling area's top padding too, so stuck or not it sits at the same
 * height. Its title row is one height everywhere, and on a phone every
 * control in it takes taps 44px around it (`.touch-targets` in styles.css).
 */
export function PageHeader({
  title,
  back,
  meta,
  actions,
  actionsBelowOnPhone,
}: PageHeaderProps) {
  const ref = useStuckHeaderHeight<HTMLElement>()
  const shell = useContext(PageShellContext)
  usePageHeaderMount(shell)
  return (
    <header
      ref={ref}
      data-testid="page-header"
      className="touch-targets flex shrink-0 flex-col max-lg:sticky max-lg:top-0 max-lg:z-30 max-lg:-mt-3 max-lg:bg-app max-lg:pt-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:flex-nowrap">
        <div
          className={`flex min-w-0 max-w-full flex-auto flex-col gap-1 md:flex-row md:items-center md:gap-3 lg:gap-4 ${actionsBelowOnPhone ? 'max-sm:basis-full' : 'max-sm:basis-3/5'}`}
        >
          <div className="flex h-11 min-w-0 items-center gap-2 md:h-10 lg:gap-4">
            <PhoneMenuButton />
            {back ?? shell?.back}
            <h1
              data-testid="page-title"
              className="truncate text-lg font-semibold text-fg"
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
        <div
          data-testid="page-header-actions"
          className={`ml-auto flex shrink-0 flex-wrap items-center gap-2 empty:hidden ${actionsBelowOnPhone ? PHONE_ACTION_ROW : ''}`}
        >
          {actions}
        </div>
      </div>
    </header>
  )
}
