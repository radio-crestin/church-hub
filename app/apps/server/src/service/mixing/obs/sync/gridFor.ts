export interface Grid {
  cols: number
  rows: number
}

/** Cameras side by side, in as square a grid as fits them. */
export function gridFor(cameras: number): Grid {
  const cols = Math.max(1, Math.ceil(Math.sqrt(cameras)))
  return { cols, rows: Math.max(1, Math.ceil(cameras / cols)) }
}
