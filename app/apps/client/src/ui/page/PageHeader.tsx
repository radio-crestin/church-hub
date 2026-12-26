import { type ReactNode, useContext } from 'react'

import { ChurchPcStatus } from '~/features/app-runtime'
import { PageShellContext } from './PageShellContext'
import { usePageHeaderMount } from './usePageHeaderMount'
import { useStuckHeaderHeight } from './useStuckHeaderHeight'
import { PhoneTopBar, PhoneTopBarSlotContext } from '../layout/phone-top-bar'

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
  /**
   * Buttons on the right: in-service actions, the ⋯ menu, then the primary.
   * On a phone at most three, as icons (`PHONE_BAR_LABEL` on their words):
   * the rest goes in ⋯.
   */
  actions?: ReactNode
  /** A line under the title saying what the page holds. */
  description?: string
  /**
   * Buttons on the description's line, right: the description is cut to that
   * line to leave them room (whole, above them, on a phone).
   */
  descriptionActions?: ReactNode
}

/**
 * Every page's top bar, the same on all of them. On a phone it is the app's
 * one-line bar above what scrolls (`PhoneTopBar`), and only the description
 * stays with the page. On a wider window: the way back, the title and its
 * facts on the left, the actions on the right. Below a large screen that row
 * stays at the top while the page scrolls under it, covering the scrolling
 * area's top padding too, so stuck or not it sits at the same height; inside
 * a workspace's tab it scrolls, under the tabs that stay.
 */
export function PageHeader({
  title,
  back,
  meta,
  actions,
  description,
  descriptionActions,
}: PageHeaderProps) {
  const ref = useStuckHeaderHeight<HTMLElement>()
  const shell = useContext(PageShellContext)
  usePageHeaderMount(shell)
  const onPhone = useContext(PhoneTopBarSlotContext) !== undefined
  const about = descriptionActions ? (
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
  )

  if (onPhone) {
    return (
      <>
        <PhoneTopBar
          title={title}
          back={back ?? shell?.back}
          meta={meta}
          actions={actions}
        />
        {about}
      </>
    )
  }
  return (
    <header
      ref={ref}
      data-testid="page-header"
      className="flex shrink-0 flex-col max-lg:sticky max-lg:top-0 max-lg:z-30 max-lg:-mt-3 max-lg:bg-app max-lg:pt-3 max-lg:in-data-below-pinned:static"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:flex-nowrap">
        <div className="flex h-11 min-w-0 max-w-full flex-auto items-center gap-2 max-sm:basis-3/5 md:h-10 lg:gap-4">
          {back ?? shell?.back}
          <h1
            data-testid="page-title"
            className="truncate text-lg font-semibold text-fg"
          >
            {title}
          </h1>
          {meta && (
            <div
              data-testid="page-header-meta"
              className="ml-1 flex min-w-0 flex-wrap items-center gap-1.5 lg:ml-0"
            >
              {meta}
            </div>
          )}
        </div>
        <div
          data-testid="page-header-actions"
          className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2 empty:hidden"
        >
          <ChurchPcStatus />
          {actions}
        </div>
      </div>
      {about}
    </header>
  )
}
