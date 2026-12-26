/** Where a unit sits among the ones that come in with it. */
export interface UnitPlace {
  /** In reading order, from 0 */
  index: number
  /** In reading order: 0 the first, 1 the last */
  order: number
  /** In its own row: 0 its left end, 1 its right end */
  across: number
  /** 0 on the first row, 1 on the last */
  down: number
  /** From the middle of its row, in em */
  fromMiddle: number
}

type Rect = Pick<DOMRect, 'left' | 'right' | 'top' | 'height'>

interface Row {
  top: number
  left: number
  right: number
}

/**
 * Places units, given in reading order, by the rows they were drawn on; `em`
 * is the text's size in the rects' own pixels (a preview is scaled).
 */
export function unitPlaces(rects: Rect[], em: number): UnitPlace[] {
  const rows: Row[] = []
  const rowOf = rects.map(({ top, left, right, height }) => {
    const row = rows.at(-1)
    if (!row || Math.abs(top - row.top) > height / 2) {
      rows.push({ top, left, right })
    } else {
      row.left = Math.min(row.left, left)
      row.right = Math.max(row.right, right)
    }
    return rows.length - 1
  })
  const part = (value: number, of: number) => (of > 0 ? value / of : 0)
  return rects.map((rect, index) => {
    const row = rows[rowOf[index]]
    const middle = (rect.left + rect.right) / 2
    return {
      index,
      order: part(index, rects.length - 1),
      across: part(middle - row.left, row.right - row.left),
      down: part(rowOf[index], rows.length - 1),
      fromMiddle: (middle - (row.left + row.right) / 2) / em,
    }
  })
}
