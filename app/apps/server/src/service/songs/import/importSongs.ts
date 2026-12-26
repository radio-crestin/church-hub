import type { SongsImportTask } from './types'
import { withKeptBody } from '../../heavy-work/request-body/withKeptBody'
import { runHeavyJob } from '../../heavy-work/runHeavyJob'
import { announceWrittenSongs } from '../../presented-song/announceWrittenSongs'
import type { BatchImportResult } from '../types'

/** The page sends its songs 500 at a time: the next ones find the process ready. */
const KEEP_MS = 10_000

/**
 * Adds the songs a request holds (importSongsJob), apart from the server.
 * The job alone reads the request, so it also refuses to overwrite songs for
 * a sender who may not (`mayOverwrite`).
 */
export function importSongs(
  req: Request,
  { mayOverwrite }: Pick<SongsImportTask, 'mayOverwrite'>,
): Promise<BatchImportResult> {
  return withKeptBody(req, (body) =>
    runHeavyJob<BatchImportResult>(
      'songs-import',
      { body, mayOverwrite } satisfies SongsImportTask,
      {
        keepMs: KEEP_MS,
        onTell: (songIds) => announceWrittenSongs(songIds as number[]),
      },
    ),
  )
}
