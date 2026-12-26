import { count, eq, inArray, isNull, type SQL, sql } from 'drizzle-orm'

import type { SongsToDelete } from './types'
import { getDatabase } from '../../../db'
import { songs } from '../../../db/schema'
import { detachLibrarySongs } from '../../mixing/performers/detachLibrarySongs'
import { writeSongsSearchIndex } from '../search'
import {
  cleanupGroupsAfterSongDelete,
  getGroupIdsForSongs,
} from '../song-groups'

function conditionOf(which: SongsToDelete): SQL {
  if ('ids' in which) {
    // As one value: thousands of them are more than a statement can hold.
    const ids = JSON.stringify(which.ids)
    return sql`${songs.id} IN (SELECT value FROM json_each(${ids}))`
  }
  return which.categoryId === null
    ? isNull(songs.categoryId)
    : eq(songs.categoryId, which.categoryId)
}

export function countSongsToDelete(which: SongsToDelete): number {
  const row = getDatabase()
    .select({ songs: count() })
    .from(songs)
    .where(conditionOf(which))
    .get()
  return row?.songs ?? 0
}

/**
 * Deletes the next of the songs, at most `limit`, with their slides, their
 * search index and the groups they leave: to run in one transaction. Answers
 * which are gone.
 */
export function deleteNextSongs(which: SongsToDelete, limit: number): number[] {
  const db = getDatabase()
  const ids = db
    .select({ id: songs.id })
    .from(songs)
    .where(conditionOf(which))
    .limit(limit)
    .all()
    .map(({ id }) => id)
  if (ids.length === 0) return ids

  // Read before the delete: a deleted song's group is no longer known.
  const groupIds = getGroupIdsForSongs(ids)
  // Bands' songs linked to them keep their title, key and tempo, sound-only.
  detachLibrarySongs(inArray(songs.id, ids))
  // Their slides go with them (CASCADE).
  db.delete(songs).where(inArray(songs.id, ids)).run()
  cleanupGroupsAfterSongDelete(groupIds)
  // Songs that are gone leave the search index.
  writeSongsSearchIndex(ids)
  return ids
}
