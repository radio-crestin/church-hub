import { type RefObject, useEffect } from 'react'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'

const FOCUSABLE =
  'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * The phone's menu takes the keyboard while it is open: focus moves into it,
 * Escape closes it, and focus goes back to what opened it (the menu button).
 */
export function useDrawerFocus({
  drawerRef,
  isOpen,
  setOpen,
  enabled,
}: {
  drawerRef: RefObject<HTMLElement | null>
  isOpen: boolean
  setOpen: (open: boolean) => void
  enabled: boolean
}): void {
  const isOpenDrawer = enabled && isOpen
  useCloseOnEscape(isOpenDrawer, () => setOpen(false))

  useEffect(() => {
    const drawer = drawerRef.current
    if (!isOpenDrawer || !drawer) return
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    drawer.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true })
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [drawerRef, isOpenDrawer])
}
