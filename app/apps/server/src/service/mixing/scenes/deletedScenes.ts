import type { mixingScenes } from '../../../db/schema'

type SceneRow = typeof mixingScenes.$inferSelect

/** How long a deleted scene can still come back (its Undo), and how many are kept. */
const KEPT_MS = 10 * 60 * 1000
const KEPT = 20

const deleted = new Map<number, { row: SceneRow; at: number }>()

/** Keeps a deleted scene's row for a while, so Undo brings back the same one. */
export function keepDeletedScene(row: SceneRow): void {
  const now = Date.now()
  for (const [id, kept] of deleted) {
    if (now - kept.at > KEPT_MS) deleted.delete(id)
  }
  deleted.set(row.id, { row, at: now })
  while (deleted.size > KEPT) deleted.delete(deleted.keys().next().value!)
}

/** Takes back a scene deleted moments ago; undefined once it is gone for good. */
export function takeDeletedScene(id: number): SceneRow | undefined {
  const kept = deleted.get(id)
  deleted.delete(id)
  return kept && Date.now() - kept.at <= KEPT_MS ? kept.row : undefined
}
