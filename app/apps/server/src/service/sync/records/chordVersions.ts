import { idByUuid } from './idByUuid'
import { getRawDatabase } from '../../../db'
import { createLogger } from '../../../utils/logger'
import type { LibraryChordVersion } from '../types'

const logger = createLogger('sync')

type Row = Omit<LibraryChordVersion, 'slides'> & { slides: string }

export function serializeChordVersions(): LibraryChordVersion[] {
  return getRawDatabase()
    .query<Row, []>(
      `SELECT v.uuid, s.uuid AS songUuid, s.title AS songTitle, u.uuid AS ownerUuid,
              v.name, v.slides, v.created_at AS createdAt, v.updated_at AS updatedAt
         FROM chord_versions v
         JOIN songs s ON s.id = v.song_id
         JOIN users u ON u.id = v.owner_user_id
        WHERE v.uuid != ''`,
    )
    .all()
    .map((row) => ({ ...row, slides: JSON.parse(row.slides) }))
}

export function upsertChordVersion(
  version: LibraryChordVersion,
): number | null {
  const songId = idByUuid('songs', version.songUuid)
  const ownerId = idByUuid('users', version.ownerUuid)
  if (songId === null || ownerId === null) {
    logger.warning(
      `Chord version ${version.uuid}: its song or owner is missing locally, left out`,
    )
    return null
  }
  getRawDatabase()
    .query(
      `INSERT INTO chord_versions (uuid, song_id, owner_user_id, name, slides, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (uuid) DO UPDATE SET
         song_id = excluded.song_id, owner_user_id = excluded.owner_user_id,
         name = excluded.name, slides = excluded.slides,
         updated_at = excluded.updated_at`,
    )
    .run(
      version.uuid,
      songId,
      ownerId,
      version.name,
      JSON.stringify(version.slides),
      version.createdAt,
      version.updatedAt,
    )
  return idByUuid('chord_versions', version.uuid)
}
