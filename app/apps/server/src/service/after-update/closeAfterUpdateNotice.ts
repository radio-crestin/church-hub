import { readAfterUpdate, saveAfterUpdate } from './afterUpdateFile'
import type { AfterUpdateNotice } from './types'

/** Closes a notice until the next update. */
export function closeAfterUpdateNotice(notice: AfterUpdateNotice): void {
  const update = readAfterUpdate()
  if (!update || update.closed.includes(notice)) return
  saveAfterUpdate({ ...update, closed: [...update.closed, notice] })
}
