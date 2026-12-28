import { useLocation } from '@tanstack/react-router'
import type { RefObject } from 'react'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { stuckCover } from '~/ui/scroll/stuckCover'

/** Room left between the player and what sticks above it. */
const GAP_PX = 8

/**
 * Brings the player to the top of the screen, just under what sticks there,
 * each time its recording is opened, from the list or from the side menu,
 * also when it already was: on a phone and in a narrow window the whole list
 * stands above it. Side by side, nothing moves, nor when the page comes back
 * as it was left.
 */
export function useShowWhenOpened(player: RefObject<HTMLElement | null>) {
  const opened = useLocation({ select: ({ state }) => state.recordingOpenedAt })
  useEffectOnChange(() => {
    if (window.matchMedia('(min-width: 1024px)').matches) return
    const panel = player.current
    const page = panel?.closest<HTMLElement>('[data-page-scroll]')
    if (!panel || !page) return
    panel.style.scrollMarginTop = `${stuckCover(page, panel) + GAP_PX}px`
    panel.scrollIntoView({ block: 'start' })
  }, [opened])
}
