/** At most `max` columns from `columns`, each the loudest of the ones it stands for (a short peak stays visible). */
export function downsampleColumns(
  columns: number[][],
  max: number,
): number[][] {
  if (columns.length <= max) return columns
  const out: number[][] = []
  for (let c = 0; c < max; c++) {
    const from = Math.floor((c * columns.length) / max)
    const to = Math.floor(((c + 1) * columns.length) / max)
    const slice = columns.slice(from, Math.max(to, from + 1))
    out.push(
      slice[0]!.map((_, row) => Math.max(...slice.map((col) => col[row]!))),
    )
  }
  return out
}
