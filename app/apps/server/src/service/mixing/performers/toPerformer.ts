import type { Performer } from './types'
import type { mixingPerformers } from '../../../db/schema/mixing-performers'

export function toPerformer(
  row: typeof mixingPerformers.$inferSelect,
  bandIds: string[],
): Performer {
  return {
    id: row.id,
    name: row.name,
    role: row.role as Performer['role'],
    userId: row.userId,
    voice: JSON.parse(row.voice),
    monitor: JSON.parse(row.monitor),
    bandIds,
    notes: row.notes,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  }
}
