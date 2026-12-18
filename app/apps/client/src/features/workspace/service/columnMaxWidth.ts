import type { WorkspacePanel } from '../types'

/**
 * The widest a column may be, in pixels: the largest limit of its panels, or
 * none (undefined) when one of them has no limit.
 */
export function columnMaxWidth(
  panelIds: string[],
  panelsById: Map<string, WorkspacePanel>,
): number | undefined {
  let widest = 0
  for (const panelId of panelIds) {
    const limit = panelsById.get(panelId)?.maxColumnWidth
    if (limit === undefined) return undefined
    widest = Math.max(widest, limit)
  }
  return widest > 0 ? widest : undefined
}
