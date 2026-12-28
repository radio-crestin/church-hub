import type { ReactNode } from 'react'

import { PagePortal } from '../components/PagePortal'

/**
 * React's `createPortal`, for the app's pages: a page stays ready after the
 * user leaves it, and what it draws outside itself (a menu, a dialog, a
 * phone's bars) must leave the screen with it. Use it in place of React's.
 * `onPut` is told when it is on screen; what it returns, when it leaves it.
 */
export function createPagePortal(
  children: ReactNode,
  container: Element | DocumentFragment,
  onPut?: () => () => void,
) {
  return (
    <PagePortal container={container} onPut={onPut}>
      {children}
    </PagePortal>
  )
}
