import type { AnyRouteMatch } from '@tanstack/react-router'

import type { OpenPage } from '../types'

/**
 * The page the router's matches lead to. The route under the root tells one
 * page from another (every song is the song page), the innermost one's address
 * what is open there. Each website of the menu is a page of its own.
 */
export function openPageOf(matches: AnyRouteMatch[]): OpenPage | undefined {
  const page = matches[1]
  const innermost = matches.at(-1)
  if (!page || !innermost) return undefined
  return {
    key: page.routeId === '/custom-page/$pageId' ? page.pathname : page.routeId,
    item: innermost.pathname + JSON.stringify(innermost.search),
  }
}
