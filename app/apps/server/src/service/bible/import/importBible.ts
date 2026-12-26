import type { BibleImportTask } from './importBibleJob'
import { withKeptBody } from '../../heavy-work/request-body/withKeptBody'
import { runHeavyJob } from '../../heavy-work/runHeavyJob'
import { indexSavedRows } from '../../search-index/rebuildSearchIndexes'
import type { BibleTranslation, CreateTranslationInput } from '../types'

/** Adds a Bible (importBibleJob) and indexes it, apart from the server. */
export async function importBible(
  task: BibleImportTask,
): Promise<BibleTranslation> {
  const translation = await runHeavyJob<BibleTranslation>('bible-import', task)
  await indexSavedRows({ translationId: translation.id })
  return translation
}

/** The Bible a request sends, as JSON. */
export const importBibleFromRequest = (req: Request) =>
  withKeptBody(req, (body) => importBible({ body }))

export const importBibleTranslation = (input: CreateTranslationInput) =>
  importBible({ input })
