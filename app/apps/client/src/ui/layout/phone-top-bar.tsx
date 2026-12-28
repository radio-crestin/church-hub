import { createContext, type ReactNode, useContext } from 'react'

import { ChurchPcStatus } from '~/features/app-runtime'
import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { InPhoneTopBarContext } from './in-phone-top-bar'
import { PhoneMenuButton, PhoneMenuContext } from './phone-menu-button'

/**
 * Where the phone layout puts the page's top bar (see PhoneTopBar): above the
 * page's scrolling area. Undefined where there is none: a wider window, or a
 * page outside the app's layout, which draws its header in itself.
 */
export const PhoneTopBarSlotContext = createContext<
  HTMLElement | null | undefined
>(undefined)

interface PhoneTopBarProps {
  title?: ReactNode
  /** The way back; none: the menu button. A page inside another has one. */
  back?: ReactNode
  /** One line of small facts under the title. */
  meta?: ReactNode
  /**
   * At most three: the main buttons, the ⋯ menu, then the primary. Each is an
   * icon of 44px (`.phone-bar-actions` in styles.css), its word spoken only
   * (`PHONE_BAR_LABEL`) or beside it (`PHONE_BAR_WORD`).
   */
  actions?: ReactNode
  /** The layout's own, while the page draws none: it isn't counted. */
  standalone?: boolean
}

/**
 * The phone app's top bar, the same on every page: one line, always in view
 * above what scrolls, clear of the phone's camera and clock. The menu, or
 * Back on a page inside another; the title, cut short, over its facts; the
 * sign that the church computer is off, while it is; then the page's main
 * buttons.
 */
export function PhoneTopBar({
  title,
  back,
  meta,
  actions,
  standalone = false,
}: PhoneTopBarProps) {
  const slot = useContext(PhoneTopBarSlotContext)
  const onBarMount = useContext(PhoneMenuContext)?.onBarMount
  if (!slot) return null
  return createPagePortal(
    <InPhoneTopBarContext.Provider value>
      <header
        data-testid="page-header"
        className="flex h-14 items-center gap-1 pl-1 pr-2"
      >
        {back || <PhoneMenuButton />}
        <div className="flex min-w-0 flex-1 flex-col justify-center">
          {title && (
            <h1
              data-testid="page-title"
              className="overflow-x-clip text-ellipsis whitespace-nowrap text-[17px] font-semibold leading-[22px] text-fg"
            >
              {title}
            </h1>
          )}
          {meta && (
            <div
              data-testid="page-header-meta"
              className="touch-targets overflow-x-clip text-ellipsis whitespace-nowrap text-xs leading-4 text-fg-hint"
            >
              {meta}
            </div>
          )}
        </div>
        <div
          data-testid="page-header-actions"
          className="phone-bar-actions flex shrink-0 items-center empty:hidden"
        >
          <ChurchPcStatus />
          {actions}
        </div>
      </header>
    </InPhoneTopBarContext.Provider>,
    slot,
    // Told before the first paint, so the layout's own bar never flashes in.
    standalone ? undefined : onBarMount,
  )
}
