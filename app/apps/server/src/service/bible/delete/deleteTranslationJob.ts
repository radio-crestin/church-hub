import type { HeavyJob } from '../../heavy-work/types'
import { deleteTranslation } from '../translations'
import type { OperationResult } from '../types'

/**
 * Deletes a Bible with its 31,000 verses in one write, about half a second:
 * stopped before its end, it is all still there.
 */
export const deleteTranslationJob: HeavyJob<number, OperationResult> = (
  id,
  work,
) => work.once('delete', () => deleteTranslation(id), DELETE_LIMIT_MS)

/** On a slow PC with other programs at work. */
const DELETE_LIMIT_MS = 60_000
