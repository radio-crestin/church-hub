import { withColumnSize } from './withColumnSize'

/** Default column widths (`'30%'`, …) with one column hidden, its width shared by the rest. */
export function sizesWithColumnHidden(
  sizes: string[],
  index: number,
): string[] {
  const layout = Object.fromEntries(
    sizes.map((size, i) => [String(i), Number.parseFloat(size)]),
  )
  const hidden = withColumnSize(layout, String(index), 0)
  return sizes.map((_, i) => `${hidden[String(i)]}%`)
}
