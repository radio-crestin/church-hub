import { fixSongLetters } from '@church-hub/song-formats'

import type { SongsImportRequest, SongsImportTask } from './types'
import { ForbiddenRequestError } from '../../heavy-work/ForbiddenRequestError'
import { InvalidRequestError } from '../../heavy-work/InvalidRequestError'
import { readKeptJson } from '../../heavy-work/request-body/readKeptJson'
import type { HeavyJob } from '../../heavy-work/types'
import { writeSongsSearchIndex } from '../search'
import { batchImportSongs } from '../songs'
import { stampSourceHashes } from '../source-link'
import type { BatchImportResult, BatchImportSongInput } from '../types'

/** Songs added in one write: about a tenth of a second, so saves hardly wait. */
const SONGS_PER_WRITE = 50

/** As a source's own sync adds them. */
const asAdded = (song: BatchImportSongInput) =>
  song.sourceId ? fixSongLetters({ ...song, slides: song.slides ?? [] }) : song

/**
 * Adds a request's songs to the library and its search index, some at a
 * time: each part is there whole, or not at all. Tells the ids of each.
 */
export const importSongsJob: HeavyJob<
  SongsImportTask,
  BatchImportResult
> = async ({ body, mayOverwrite }, work) => {
  const request = await readKeptJson<SongsImportRequest>(body)
  const { songs, categoryId, overwriteDuplicates, skipManuallyEdited } = request
  if (!Array.isArray(songs))
    throw new InvalidRequestError('Missing songs array')
  if (overwriteDuplicates && !mayOverwrite)
    throw new ForbiddenRequestError('songs.edit')

  const all: BatchImportResult = {
    successCount: 0,
    failedCount: 0,
    skippedCount: 0,
    songIds: [],
    errors: [],
  }
  for (let at = 0; at < songs.length; at += SONGS_PER_WRITE) {
    const added = await work.once(`songs-${at}`, () => {
      const result = batchImportSongs(
        songs.slice(at, at + SONGS_PER_WRITE).map(asAdded),
        categoryId,
        overwriteDuplicates,
        skipManuallyEdited,
      )
      stampSourceHashes(result.songIds)
      writeSongsSearchIndex(result.songIds)
      return result
    })
    work.tell(added.songIds)
    all.successCount += added.successCount
    all.failedCount += added.failedCount
    all.skippedCount += added.skippedCount
    all.songIds.push(...added.songIds)
    all.errors.push(...added.errors)
  }
  return all
}
