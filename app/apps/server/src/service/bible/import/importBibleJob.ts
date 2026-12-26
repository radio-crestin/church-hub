import { parseBibleXml } from './parseBibleXml'
import { saveTranslation } from './saveTranslation'
import { InvalidRequestError } from '../../heavy-work/InvalidRequestError'
import { readKeptJson } from '../../heavy-work/request-body/readKeptJson'
import type { KeptBody } from '../../heavy-work/request-body/types'
import type { HeavyJob } from '../../heavy-work/types'
import type { BibleTranslation, CreateTranslationInput } from '../types'

export type BibleImportTask =
  | { input: CreateTranslationInput }
  /** A request that sent the input as JSON. */
  | { body: KeptBody }

/** A Bible's 31,000 verses on a slow PC. */
const SAVE_LIMIT_MS = 60_000

/** Parses a Bible and adds it to the library; its search index comes after. */
export const importBibleJob: HeavyJob<
  BibleImportTask,
  BibleTranslation
> = async (task, work) => {
  const input =
    'input' in task
      ? task.input
      : await readKeptJson<CreateTranslationInput>(task.body)
  const { name, abbreviation, language, xmlContent } = input
  if (!name || !abbreviation || !language || !xmlContent) {
    throw new InvalidRequestError(
      'Missing required fields: name, abbreviation, language, xmlContent',
    )
  }
  const parsed = parseBibleXml(xmlContent, language)
  return work.once('save', () => saveTranslation(input, parsed), SAVE_LIMIT_MS)
}
