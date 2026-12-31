import type { WorkspaceColumn, WorkspaceLayout } from '../types'

/**
 * The default widths of the columns on screen. A page names one for each of
 * its default columns; while some of those have nothing to show, the others
 * share the whole width in the same proportion. Widths named for the columns
 * on screen already stay as they are.
 */
export function defaultSizesOf(
  columns: WorkspaceColumn[],
  defaultLayout: WorkspaceLayout,
  sizes: string[],
): string[] {
  if (sizes.length !== defaultLayout.columns.length) return sizes
  const widths = columns.map(({ id }) =>
    Number.parseFloat(
      sizes[defaultLayout.columns.findIndex((column) => column.id === id)],
    ),
  )
  const total = widths.reduce((sum, width) => sum + width, 0)
  // A column the operator made has no default of its own.
  if (Number.isNaN(total)) return sizes
  return widths.map((width) => `${(width * 100) / total}%`)
}
