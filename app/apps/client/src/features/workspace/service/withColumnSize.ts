/** Column id → its share of the width, in percent (react-resizable-panels' Layout). */
export type ColumnSizes = Record<string, number>

/**
 * The layout with one column at `size` percent and the others filling the
 * rest in the proportions they had: hiding the preview hands its width to
 * the columns on both sides of it, and showing it takes it back from both.
 */
export function withColumnSize(
  layout: ColumnSizes,
  columnId: string,
  size: number,
): ColumnSizes {
  const othersTotal = Object.entries(layout)
    .filter(([id]) => id !== columnId)
    .reduce((total, [, share]) => total + share, 0)
  const scale = othersTotal > 0 ? (100 - size) / othersTotal : 0
  return Object.fromEntries(
    Object.entries(layout).map(([id, share]) => [
      id,
      id === columnId ? size : share * scale,
    ]),
  )
}
