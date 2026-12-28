/**
 * What SourceRow holds. A message that needs more room than the row grows up,
 * over the watch page's row, so nothing under the panel moves.
 */
export const SOURCE_ROW_CONTENT =
  'absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-b-xl border-t border-line bg-panel px-3 py-1.5 text-sm'

/**
 * How tall: its own row, or both rows whole (104 + 56px under each other,
 * 48 + 48px on one line each), never half of the watch page's.
 */
export const SOURCE_ROW_HEIGHT = {
  own: 'min-h-full',
  bothWhenStacked: 'min-h-40 @xl:min-h-full',
  both: 'min-h-40 @xl:min-h-24',
} as const
