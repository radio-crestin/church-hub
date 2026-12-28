/**
 * The panel's heights, the same whatever a row says. A row is one line, 48px;
 * where the panel is narrow its link goes under its words, taller for fingers.
 */
export const LINK_ROW = 'h-22 @max-xl:touch:h-28 @xl:h-12'
export const SOURCE_ROW = 'h-12'

/** Both last rows whole: a message that needs room never covers half a row. */
export const LAST_TWO_ROWS_STACKED = '@max-xl:min-h-34 @max-xl:touch:min-h-40'
export const LAST_TWO_ROWS = `${LAST_TWO_ROWS_STACKED} @xl:min-h-24`
