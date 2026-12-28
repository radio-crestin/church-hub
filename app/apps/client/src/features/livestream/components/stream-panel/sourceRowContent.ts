import { LAST_TWO_ROWS, LAST_TWO_ROWS_STACKED } from './rowHeights'

/**
 * What SourceRow holds. A message that needs more room than the row grows up,
 * over the watch page's row, so nothing under the panel moves. The other way
 * round, a problem of the watch page's covers it.
 */
export const SOURCE_ROW_CONTENT =
  'absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 rounded-b-xl border-t border-line bg-panel px-3 py-1 text-sm'

/** How tall: its own row, or the watch page's too. */
export const SOURCE_ROW_HEIGHT = {
  own: 'min-h-full',
  bothWhenStacked: `z-20 ${LAST_TWO_ROWS_STACKED} @xl:min-h-full`,
  both: `z-20 ${LAST_TWO_ROWS}`,
} as const
