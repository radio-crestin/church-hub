import type { MixParamValue } from '../types'

/** A drag left without its end is closed this long after its last move. */
const GESTURE_IDLE_MS = 1500

interface GestureRow {
  /** The logged change the gesture keeps rewriting; null while it sits where it began. */
  id: number | null
  groupId: string
  /** What the console had when the gesture began: what its undo writes back. */
  before: MixParamValue | null
  lastAt: number
}

const rows = new Map<string, GestureRow>()

const rowKey = (gestureId: string, paramKey: string) =>
  `${gestureId}|${paramKey}`

function dropIdle(now: number): void {
  for (const [key, row] of rows) {
    if (now - row.lastAt > GESTURE_IDLE_MS) rows.delete(key)
  }
}

/** The change a drag already logged for this parameter, if it is still moving. */
export function gestureRow(
  gestureId: string,
  paramKey: string,
): GestureRow | undefined {
  dropIdle(Date.now())
  return rows.get(rowKey(gestureId, paramKey))
}

/** Remembers the drag's logged change, or forgets it when the drag ended. */
export function keepGestureRow(
  gestureId: string,
  paramKey: string,
  row: Omit<GestureRow, 'lastAt'>,
  ended: boolean,
): void {
  const key = rowKey(gestureId, paramKey)
  if (ended) rows.delete(key)
  else rows.set(key, { ...row, lastAt: Date.now() })
}
