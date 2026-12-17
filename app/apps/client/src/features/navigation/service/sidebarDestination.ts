import type { NavigateOptions } from '@tanstack/react-router'

import { getSongsLastVisited } from './lastVisitedStorage'

/**
 * Where a sidebar page opens from another page: Songs on the song last open
 * there (useOpenSongsSection), any other page on its own address (Bible and
 * Programs send it on to the chapter or program last open there themselves).
 */
export function sidebarDestination(to: string): NavigateOptions {
  const songId = to === '/songs' ? getSongsLastVisited()?.songId : undefined
  if (songId) {
    return { to: '/songs/$songId', params: { songId: String(songId) } }
  }
  // The sidebar's pages are configured by address, not typed routes.
  return { to } as NavigateOptions
}
