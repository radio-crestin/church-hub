import type { Database } from 'bun:sqlite'
import { KNOWN_FIELDS } from '../../service/sync/unknown-fields/knownNames'
import { withoutNamed } from '../../service/sync/unknown-fields/withoutNamed'
import { tableExists } from '../tableExists'

/**
 * The later fields v0.1.128 knew, the last version that kept no list. Never
 * add one here: a field that came after them is one they all skipped.
 */
const KNEW_BY_V0_1_128: ReadonlySet<string> = new Set([
  'song.alternateTitles',
  'song.background',
  'song.tagUuids',
  'song.otherVersions',
  'schedule.playback',
  'schedule.playback.autoplaySeconds',
  'schedule.playback.autoplayByText',
  'schedule.playback.loop',
  'schedule.playback.musicVolume',
  'schedule.playback.startOnAppStart',
  'schedule.playback.startTrigger',
  'schedule.playback.stopTrigger',
  'schedule.otherVersions',
  'schedule.items.itemConfig',
  'schedule.items.childScheduleUuid',
  'schedule.items.advanceSeconds',
  'schedule.items.isSung',
  'schedule.items.sungAt',
  'song_bookmark.songTitle',
  'user.email',
  'chord_version.songTitle',
  'user_chord_choice.songTitle',
])

/**
 * Whether a version older than the one that brought `table` synced this data
 * first: each version makes its tables before the sync's own, so one that
 * stands after them came with a later update.
 */
const syncedBefore = (db: Database, table: string): boolean =>
  db
    .query<unknown, [string]>(
      `SELECT 1 FROM sqlite_master synced, sqlite_master later
        WHERE synced.name = 'sync_state' AND later.name = ?
          AND synced.rowid < later.rowid`,
    )
    .get(table) !== null

/**
 * How a row was before an edit still to send (`sync_edit_bases`) can be the
 * church's own, which v0.1.119 to v0.1.128 joined that edit with: it holds
 * what they had no place for in the row. Left in, the empty field here would
 * read as cleared on purpose, and be cleared for the whole church.
 */
function forgetUnknownInBases(db: Database): void {
  if (!tableExists(db, 'sync_edit_bases')) return
  const unknown = new Set(
    KNOWN_FIELDS.filter(
      ({ name, isLater }) => isLater && !KNEW_BY_V0_1_128.has(name),
    ).map(({ name }) => name),
  )
  const bases = db
    .query<{ entity_type: string; entity_uuid: string; data: string }, []>(
      'SELECT entity_type, entity_uuid, data FROM sync_edit_bases',
    )
    .all()
  for (const { entity_type, entity_uuid, data } of bases) {
    db.query(
      `UPDATE sync_edit_bases SET data = ?
        WHERE entity_type = ? AND entity_uuid = ?`,
    ).run(
      JSON.stringify(withoutNamed(entity_type, JSON.parse(data), unknown)),
      entity_type,
      entity_uuid,
    )
  }
}

/**
 * Before v0.1.129 the app kept no list of what it had read of a church's
 * data (`sync_known_names`), and never read again what an older version had
 * skipped. So this data may lack whatever the first version that synced it
 * didn't know: before v0.1.119 (`song_music_links`) the versions kept with a
 * row, before v0.1.109 (`seeded_defaults`) any later field, and in all of
 * them a setting and every field that came after them. An account's email counts as read once the last version
 * knew accounts (cloud sync, v0.1.107): one removed there, and not sent yet,
 * must not come back. Once, before the sync's own steps make their tables; a
 * new install has nothing to note.
 */
export function noteNamesKnownBefore(db: Database): void {
  if (tableExists(db, 'sync_known_names')) return
  const syncs = tableExists(db, 'sync_state')
  const knewAccounts = tableExists(db, 'sync_versions')
  const isRead = (name: string) =>
    name === 'user.email'
      ? knewAccounts
      : !syncedBefore(
          db,
          name.endsWith('.otherVersions')
            ? 'song_music_links'
            : 'seeded_defaults',
        )
  db.transaction(() => {
    db.run(`CREATE TABLE sync_known_names (
      transport TEXT PRIMARY KEY,
      names TEXT NOT NULL
    )`)
    if (!syncs) return
    forgetUnknownInBases(db)
    const names = KNOWN_FIELDS.filter(
      ({ name, isLater }) =>
        !isLater || (KNEW_BY_V0_1_128.has(name) && isRead(name)),
    ).map(({ name }) => name)
    for (const transport of ['cloud', 'drive']) {
      db.query(
        'INSERT INTO sync_known_names (transport, names) VALUES (?, ?)',
      ).run(transport, JSON.stringify(names))
    }
  })()
}
