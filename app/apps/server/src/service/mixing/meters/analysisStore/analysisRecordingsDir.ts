import { dirname, join } from 'node:path'

import { getDatabasePath } from '../../../../utils/paths'
import { MixingInputError } from '../../console/mixingErrors'

/** Where stopped analyser recordings are kept: `mixing/analysis` next to the database. */
export function analysisRecordingsDir(): string {
  return join(dirname(getDatabasePath()), 'mixing', 'analysis')
}

/** One kept recording's file; refuses an id that isn't a recording's (`rec-<ms>`). */
export function analysisRecordingFile(id: string): string {
  if (!/^rec-\d+$/.test(id)) {
    throw new MixingInputError(
      `Not an analyser recording id: "${id}" (they look like rec-1766140000000)`,
    )
  }
  return join(analysisRecordingsDir(), `${id}.json`)
}
