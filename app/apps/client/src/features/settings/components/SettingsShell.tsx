import type { ReactNode } from 'react'

import { useIsPhone } from '~/hooks/useIsPhone'
import { PageHeader } from '~/ui/page'

interface SettingsShellProps {
  title: string
  /** The rail under the title: the search, the groups. */
  rail: ReactNode
  /** On a phone the rail alone (the list), else the open page alone. */
  showsRail: boolean
  /** The open page. */
  children: ReactNode
  className?: string
  contentTestId?: string
}

/**
 * The frame of Settings: a rail (title, grouped rows) and the open page on
 * `bg-app`, in one bordered card, each scrolling on its own. On a phone it is
 * master-detail, the rail or the page with its own way back, and scrolls as a
 * whole under its top bar.
 */
export function SettingsShell({
  title,
  rail,
  showsRail,
  children,
  className = '',
  contentTestId,
}: SettingsShellProps) {
  const isPhone = useIsPhone()
  return (
    <div
      className={`flex flex-col md:overflow-hidden md:flex-row md:rounded-xl md:border md:border-line md:bg-panel ${className}`}
    >
      <aside
        className={`${
          showsRail ? 'flex' : 'hidden'
        } min-h-0 w-full shrink-0 flex-col md:flex md:w-56 md:border-r md:border-line md:bg-panel lg:w-60`}
      >
        {isPhone && showsRail && <PageHeader title={title} />}
        <div className="shrink-0 pb-3 max-md:hidden md:px-4 md:pt-4">
          <h1 className="text-base font-semibold text-fg">{title}</h1>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 py-4 md:overflow-y-auto md:px-3 md:pt-0">
          {rail}
        </div>
      </aside>
      <section
        className={`${
          showsRail ? 'hidden' : 'flex'
        } min-h-0 min-w-0 flex-1 flex-col md:flex md:bg-app`}
      >
        <div className="scrollbar-thin flex min-h-0 flex-1 flex-col md:overflow-y-auto">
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
