import { runHeavyJob } from '../../heavy-work/runHeavyJob'
import { resetVerseSearchState } from '../text-search/verseSearchState'
import type { OperationResult } from '../types'

/** Deletes a Bible (deleteTranslationJob), apart from the server. */
export async function deleteBible(id: number): Promise<OperationResult> {
  const result = await runHeavyJob<OperationResult>('bible-delete', id)
  if (result.success) resetVerseSearchState()
  return result
}
