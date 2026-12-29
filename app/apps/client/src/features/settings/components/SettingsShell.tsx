import type { ReactNode } from 'react'

import { useIsPhone } from '~/hooks/useIsPhone'
import { PageHeader } from '~/ui/page'

interface SettingsShellProps {
  title: string
  /**
   * `h1` for a page of its own (Settings), whose title on a phone is the
   * app's top bar (PageHeader); `h2` inside one (Mixing's Routing & FX).
   */
  titleAs?: 'h1' | 'h2'
  /** The rail under the title: the search, the groups. */
  rail: ReactNode
  /** On a phone the rail alone (the list), else the open page alone. */
  showsRail: boolean
  /** The open page. */
  children: ReactNode
  /** Its height: the window's (Settings) or what its parent leaves (Routing & FX). */
  className?: string
  railLabel?: string
  contentTestId?: string
  testId?: string
}

/**
 * The settings look, shared by Settings and Mixing's Routing & FX: a rail (title,
 * grouped rows) and the open page on `bg-app`, in one bordered card, each
 * scrolling on its own. On a phone it is master-detail: the rail, or the
 * page with its own way back.
 */
export function SettingsShell({
  title,
  titleAs: Title = 'h1',
  rail,
  showsRail,
  children,
  className = '',
  railLabel,
  contentTestId,
  testId,
}: SettingsShellProps) {
  // A page of its own scrolls as a whole on a phone, under its top bar.
  const ownPage = Title === 'h1'
  const isPhone = useIsPhone()
  const scrolls = ownPage ? 'md:overflow-y-auto' : 'overflow-y-auto'
  return (
    <div
      data-testid={testId}
      className={`flex flex-col ${ownPage ? 'md:overflow-hidden' : 'overflow-hidden'} md:flex-row md:rounded-xl md:border md:border-line md:bg-panel ${className}`}
    >
      <aside
        aria-label={railLabel}
        className={`${
          showsRail ? 'flex' : 'hidden'
        } min-h-0 w-full shrink-0 flex-col md:flex md:w-56 md:border-r md:border-line md:bg-panel lg:w-60`}
      >
        {ownPage && isPhone && showsRail && <PageHeader title={title} />}
        <div
          className={`shrink-0 pb-3 md:px-4 md:pt-4 ${ownPage ? 'max-md:hidden' : ''}`}
        >
          <Title className="text-base font-semibold text-fg">{title}</Title>
        </div>
        <div
          className={`scrollbar-thin min-h-0 flex-1 pb-4 md:px-3 ${scrolls} ${ownPage ? 'pt-4 md:pt-0' : ''}`}
        >
          {rail}
        </div>
      </aside>
      <section
        className={`${
          showsRail ? 'hidden' : 'flex'
        } min-h-0 min-w-0 flex-1 flex-col md:flex md:bg-app`}
      >
        <div
          className={`scrollbar-thin flex min-h-0 flex-1 flex-col ${scrolls}`}
        >
          <div
            className="flex w-full flex-[1_0_auto] flex-col md:p-6"
            data-testid={contentTestId}
          >
            {/* On a phone's list no page is open, so none draws its top bar. */}
            {!(isPhone && showsRail) && children}
          </div>
        </div>
      </section>
    </div>
  )
}
