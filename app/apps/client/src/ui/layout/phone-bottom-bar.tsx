import { createContext, type ReactNode, useContext } from 'react'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'

/** Where the phone layout puts a page's own bottom bar (see PhoneBottomBar). */
export const PhoneBottomBarSlotContext = createContext<HTMLElement | null>(null)

/**
 * A page's own controls at the bottom of a phone screen, under the thumb, in
 * place of the live strip (the page's previous, hide and next), on screens
 * narrower than Tailwind's `lg`, where pages take their phone layout. A page
 * that keeps the tab bar (the Bible, a song) has it under its controls; one
 * without takes the tab bar's place too.
 */
export function PhoneBottomBar({
  children,
  keepsTabBar = false,
}: {
  children: ReactNode
  keepsTabBar?: boolean
}) {
  const slot = useContext(PhoneBottomBarSlotContext)
  if (!slot) return null
  return createPagePortal(
    <div
      data-phone-bottom-bar=""
      data-replaces-tab-bar={keepsTabBar ? undefined : ''}
      className="lg:hidden"
    >
      {children}
    </div>,
    slot,
  )
}
