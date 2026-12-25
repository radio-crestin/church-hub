import type { MixLocator } from './types'
import type { mixingLocators } from '../../../db/schema'

export function toLocator(row: typeof mixingLocators.$inferSelect): MixLocator {
  return {
    id: row.id,
    name: row.name,
    at: row.at.getTime(),
    note: row.note,
    recordingId: row.recordingId,
    recordingAtMs: row.recordingAtMs,
  }
}
