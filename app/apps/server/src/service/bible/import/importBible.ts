import type { BibleImportTask } from './importBibleJob'
import { createLogger } from '../../../utils/logger'
import { withKeptBody } from '../../heavy-work/request-body/withKeptBody'
import { runHeavyJob } from '../../heavy-work/runHeavyJob'
import { rebuildSearchIndexes } from '../../search-index/rebuildSearchIndexes'
import type { BibleTranslation, CreateTranslationInput } from '../types'

const logger = createLogger('bible:import')

/** Adds a Bible (importBibleJob) and indexes it, apart from the server. */
export async function importBible(
  task: BibleImportTask,
): Promise<BibleTranslation> {
  const translation = await runHeavyJob<BibleTranslation>('bible-import', task)
  try {
    await rebuildSearchIndexes({ translationId: translation.id })
  } catch (error) {
    // The Bible is there: a search index left short is built at the next start.
    logger.error(`${translation.abbreviation} was not indexed: ${error}`)
  }
  return translation
}

/** The Bible a request sends, as JSON. */
export const importBibleFromRequest = (req: Request) =>
  withKeptBody(req, (body) => importBible({ body }))

export const importBibleTranslation = (input: CreateTranslationInput) =>
  importBible({ input })
