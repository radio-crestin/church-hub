import { idByUuid } from './idByUuid'
import { getRawDatabase } from '../../../db'
import { createLogger } from '../../../utils/logger'
import type { LibraryChordChoice } from '../types'

const logger = createLogger('sync')

export function serializeChordChoices(): LibraryChordChoice[] {
  return getRawDatabase()
    .query<LibraryChordChoice, []>(
      `SELECT c.uuid, u.uuid AS userUuid, s.uuid AS songUuid, s.title AS songTitle,
              v.uuid AS chordVersionUuid,
              c.created_at AS createdAt, c.updated_at AS updatedAt
         FROM user_chord_choices c
         JOIN users u ON u.id = c.user_id
         JOIN songs s ON s.id = c.song_id
         LEFT JOIN chord_versions v ON v.id = c.chord_version_id
        WHERE c.uuid != ''`,
    )
    .all()
}

export function upsertChordChoice(choice: LibraryChordChoice): number | null {
  const userId = idByUuid('users', choice.userUuid)
  const songId = idByUuid('songs', choice.songUuid)
  if (userId === null || songId === null) {
    logger.warning(
      `Chord choice ${choice.uuid}: its user or song is missing locally, left out`,
    )
    return null
  }
  // A version this device lacks reads as the default.
  const versionId = choice.chordVersionUuid
    ? idByUuid('chord_versions', choice.chordVersionUuid)
    : null
  const db = getRawDatabase()
  // One pick per user and song: another device's row for them gives way.
  db.query(
    'DELETE FROM user_chord_choices WHERE user_id = ? AND song_id = ? AND uuid != ?',
  ).run(userId, songId, choice.uuid)
  db.query(
    `INSERT INTO user_chord_choices (uuid, user_id, song_id, chord_version_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (uuid) DO UPDATE SET
       user_id = excluded.user_id, song_id = excluded.song_id,
       chord_version_id = excluded.chord_version_id,
       updated_at = excluded.updated_at`,
  ).run(
    choice.uuid,
    userId,
    songId,
    versionId,
    choice.createdAt,
    choice.updatedAt,
  )
  return idByUuid('user_chord_choices', choice.uuid)
}
