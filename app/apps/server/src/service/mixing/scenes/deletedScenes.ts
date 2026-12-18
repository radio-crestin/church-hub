import type { mixingScenes } from '../../../db/schema'
import { DeletedRows } from '../deletedRows'

/** Scenes deleted moments ago, for their Undo. */
export const deletedScenes = new DeletedRows<typeof mixingScenes.$inferSelect>()
