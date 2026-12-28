import type { AnyRouteMatch } from '@tanstack/react-router'

/**
 * Whether the matches can't be drawn yet: the router may turn to a page still
 * on its way (a song reopened over its list), which draws nothing till it is in.
 */
export function areLoading(matches: AnyRouteMatch[]): boolean {
  return matches.some(({ status }) => status === 'pending')
}
