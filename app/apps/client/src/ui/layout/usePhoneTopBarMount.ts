import { useContext, useLayoutEffect } from 'react'

import { PhoneMenuContext } from './phone-menu-button'

/**
 * Tells the layout, before the first paint, that the page draws its own top
 * bar, so the layout's own (the menu alone) never flashes in.
 */
export function usePhoneTopBarMount(isPageBar: boolean) {
  const onBarMount = useContext(PhoneMenuContext)?.onBarMount
  useLayoutEffect(
    () => (isPageBar ? onBarMount?.() : undefined),
    [isPageBar, onBarMount],
  )
}
