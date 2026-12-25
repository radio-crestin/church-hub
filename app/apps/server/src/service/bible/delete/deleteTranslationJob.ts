import { deleteTranslationInSlices } from './deleteTranslationInSlices'
import type { HeavyJob } from '../../heavy-work/types'
import type { OperationResult } from '../types'

/** Deletes a Bible with its 31,000 verses. */
export const deleteTranslationJob: HeavyJob<number, OperationResult> = (id) =>
  deleteTranslationInSlices(id)
