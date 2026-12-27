import type { ReactNode } from 'react'

import { PagePortal } from '../components/PagePortal'

/**
 * React's `createPortal`, for the app's pages: a page stays ready after the
 * user leaves it, and what it draws outside itself (a menu, a dialog, a
 * phone's bars) must leave the screen with it. Use it in place of React's.
 */
export function createPagePortal(
  children: ReactNode,
  container: Element | DocumentFragment,
) {
  return <PagePortal container={container}>{children}</PagePortal>
}
