import type { ParsedPptResult } from './parsePpt'
import { withKeptBody } from '../heavy-work/request-body/withKeptBody'
import { runHeavyJob } from '../heavy-work/runHeavyJob'

/** The page converts its files one after another: the next finds the process ready. */
const KEEP_MS = 10_000

/** Reads the slides of the PowerPoint file a request sends (pptConvertJob). */
export const convertPpt = (req: Request) =>
  withKeptBody(req, (body) =>
    runHeavyJob<Pick<ParsedPptResult, 'title' | 'slides'>>(
      'ppt-convert',
      { body },
      { keepMs: KEEP_MS },
    ),
  )
