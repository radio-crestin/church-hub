import { type ParsedPptResult, parsePptFile } from './parsePpt'
import { InvalidRequestError } from '../heavy-work/InvalidRequestError'
import { readKeptJson } from '../heavy-work/request-body/readKeptJson'
import type { KeptBody } from '../heavy-work/request-body/types'
import type { HeavyJob } from '../heavy-work/types'

/** Reads the slides of an old PowerPoint file a request sent (base64). */
export const pptConvertJob: HeavyJob<
  { body: KeptBody },
  Pick<ParsedPptResult, 'title' | 'slides'>
> = async ({ body }) => {
  const { data, filename } = await readKeptJson<{
    data?: string
    filename?: string
  }>(body)
  if (!data) throw new InvalidRequestError('Missing PPT data')
  const parsed = await parsePptFile(Buffer.from(data, 'base64'), filename)
  if (!parsed.success) throw new Error(parsed.error)
  return { title: parsed.title, slides: parsed.slides }
}
