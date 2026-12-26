import type { SongsImportTask } from './types'
import { withKeptBody } from '../../heavy-work/request-body/withKeptBody'
import { runHeavyJob } from '../../heavy-work/runHeavyJob'
import { noticeSongsIndexed } from '../noticeSongsIndexed'
import type { BatchImportResult } from '../types'

/** The page sends its songs 500 at a time: the next ones find the process ready. */
const KEEP_MS = 10_000

/** Adds the songs a request holds (importSongsJob), apart from the server. */
export function importSongs(req: Request): Promise<BatchImportResult> {
  return withKeptBody(req, (body) =>
    runHeavyJob<BatchImportResult>(
      'songs-import',
      { body } satisfies SongsImportTask,
      {
        keepMs: KEEP_MS,
        onTell: (songIds) => void noticeSongsIndexed(songIds as number[]),
      },
    ),
  )
}
