import type { WorkspaceColumn, WorkspaceLayout } from '../types'

/**
 * The default widths of the columns on screen. A page names one for each of
 * its default columns; while some of those have nothing to show, the others
 * share the whole width in the same proportion. A column the operator made is
 * as wide as the narrowest one. Widths named for the columns on screen already
 * stay as they are.
 */
export function defaultSizesOf(
  columns: WorkspaceColumn[],
  defaultLayout: WorkspaceLayout,
  sizes: string[],
): string[] {
  if (sizes.length !== defaultLayout.columns.length) return sizes
  const defaults = new Map(
    defaultLayout.columns.map(({ id }, index) => [
      id,
      Number.parseFloat(sizes[index]),
    ]),
  )
  const narrowest = Math.min(...defaults.values())
  const widths = columns.map(({ id }) => defaults.get(id) ?? narrowest)
  const total = widths.reduce((sum, width) => sum + width, 0)
  return widths.map((width) => `${(width * 100) / total}%`)
}
