import type { MouseEvent } from 'react'

import { createLogger } from '~/utils/logger'
import { canOpenPageWindows } from './canOpenPageWindows'
import { openPageElsewhere, type SidebarPageTarget } from './openPageElsewhere'
import { useOpenPageInWindow } from './useOpenPageInWindow'

const logger = createLogger('app:sidebar')

type AnchorMouseEvent = MouseEvent<HTMLAnchorElement>

const isMiddle = (event: AnchorMouseEvent) => event.button === 1

function block(event: AnchorMouseEvent) {
  event.preventDefault()
  event.stopPropagation()
}

/**
 * The mouse handlers of a page link in the sidebar: a middle click opens the
 * page elsewhere (a window or a tab) and never navigates; a page set to
 * always open in a new window opens (or focuses) it on a left click;
 * otherwise the left click goes to `onClick`.
 */
export function useSidebarLinkHandlers(
  target: SidebarPageTarget,
  onClick?: (event: AnchorMouseEvent) => void,
) {
  const openInWindow = useOpenPageInWindow()

  return {
    onClick: (event: AnchorMouseEvent) => {
      if (isMiddle(event)) return block(event)
      if (
        target.nativeWindowSettings?.forceNativeWindow &&
        canOpenPageWindows()
      ) {
        logger.debug(`${target.pageId} always opens in a new window`)
        block(event)
        void openInWindow(target)
        return
      }
      onClick?.(event)
    },
    onMouseDown: (event: AnchorMouseEvent) => isMiddle(event) && block(event),
    onMouseUp: (event: AnchorMouseEvent) => isMiddle(event) && block(event),
    onAuxClick: (event: AnchorMouseEvent) => {
      if (!isMiddle(event)) return
      logger.debug(`Middle-click on ${target.pageId}: opening it elsewhere`)
      block(event)
      openPageElsewhere(target)
    },
  }
}
