import { type ReactNode, useContext } from 'react'

import { ChurchPcStatus } from '~/features/app-runtime'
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
   * On a phone, everything on the title's line: the menu, a bare Back
   * chevron, the title (cut short with an ellipsis) over its facts in small
   * type, then the actions as 44px icons. For the song and the Bible, whose
   * content then starts right under one compact bar.
   */
  oneLineOnPhone?: boolean
  /** A line under the title saying what the page holds. */
  description?: string
  /**
   * Buttons on the description's line, right: the description is cut to that
   * line to leave them room (whole, above them, on a phone).
   */
  descriptionActions?: ReactNode
}

/**
 * The actions beside the title on a phone, one line with it: each a 44px
 * square (a full touch target) with a 20px icon, a word only where one is
 * shown (what is on screen).
 */
const PHONE_ONE_LINE_ACTIONS =
  'max-md:gap-1 max-md:[&_button]:h-11 max-md:[&_button]:w-auto max-md:[&_button]:min-w-11 max-md:[&_button_svg]:size-5'

/**
 * Every page's top bar, the same on all of them: the phone's menu button, the
 * way back, the title and its facts on the left, the actions on the right
 * (on a phone, beside the title while they take under two fifths of the row,
 * else under it, or always beside it with `oneLineOnPhone`). Below a
 * large screen it stays at the top while the page scrolls under it, covering
 * the scrolling area's top padding too, so stuck or not it sits at the same
 * height; inside a workspace's tab it scrolls, under the tabs that stay. Its title row is one height everywhere, and on a phone every
 * control in it takes taps 44px around it (`.touch-targets` in styles.css).
 */
export function PageHeader({
  title,
  back,
  meta,
  actions,
  oneLineOnPhone,
  description,
  descriptionActions,
}: PageHeaderProps) {
  const ref = useStuckHeaderHeight<HTMLElement>()
  const shell = useContext(PageShellContext)
  usePageHeaderMount(shell)
  const heading = (
    <h1
      data-testid="page-title"
      className={`truncate text-lg font-semibold text-fg ${oneLineOnPhone ? 'max-md:text-base max-md:leading-5' : ''}`}
    >
      {title}
    </h1>
  )
  return (
    <header
      ref={ref}
      data-testid="page-header"
      className="touch-targets flex shrink-0 flex-col max-lg:sticky max-lg:top-0 max-lg:z-30 max-lg:-mt-3 max-lg:bg-app max-lg:pt-3 max-lg:in-data-below-pinned:static"
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:flex-nowrap ${oneLineOnPhone ? 'max-md:flex-nowrap max-md:gap-x-2' : ''}`}
      >
        <div
          className={`flex min-w-0 max-w-full flex-auto flex-col gap-1 md:flex-row md:items-center md:gap-3 lg:gap-4 ${oneLineOnPhone ? 'max-md:flex-1' : 'max-sm:basis-3/5'}`}
        >
          <div
            className={`flex h-11 min-w-0 items-center gap-2 md:h-10 lg:gap-4 ${oneLineOnPhone ? 'max-md:gap-1' : ''}`}
          >
            <PhoneMenuButton />
            {back ?? shell?.back}
            {oneLineOnPhone ? (
              // On a phone the title over its facts; from a tablet up the
              // wrapper steps aside and they sit in a row, as on every page.
              <div className="flex min-w-0 flex-1 flex-col justify-center md:contents">
                {heading}
                {meta && (
                  <div
                    data-testid="page-header-meta"
                    className="-ml-1.5 flex min-w-0 items-center gap-0.5 overflow-hidden whitespace-nowrap md:ml-1 md:flex-wrap lg:ml-0 md:gap-1.5 md:overflow-visible"
                  >
                    {meta}
                  </div>
                )}
              </div>
            ) : (
              heading
            )}
          </div>
          {meta && !oneLineOnPhone && (
            <div className="flex flex-wrap items-center gap-1.5 pl-1 md:pl-0">
              {meta}
            </div>
          )}
        </div>
        <div
          data-testid="page-header-actions"
          className={`ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2 empty:hidden ${oneLineOnPhone ? PHONE_ONE_LINE_ACTIONS : ''}`}
        >
          <ChurchPcStatus />
          {actions}
        </div>
      </div>
      {descriptionActions ? (
        <div className="flex flex-wrap items-center gap-2 md:flex-nowrap">
          {description && (
            <p
              data-tooltip={description}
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
    </header>
  )
}
