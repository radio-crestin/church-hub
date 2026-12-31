import { JOINABLE_ROWS, type JoinableRow, writtenFields } from './joinableRows'
import type { OtherVersion } from './otherVersion'
import { getOtherVersions, setOtherVersions } from './otherVersionsStore'
import { getRawDatabase } from '../../../db'
import { dirtyKey } from '../mergeLibraries'
import { upsertLibrarySchedule } from '../records/upsertLibrarySchedule'
import { upsertLibrarySong } from '../records/upsertLibrarySong'
import { serializeLibrary } from '../serializeLibrary'
import { getSyncState } from '../syncStateStore'
import type { LibrarySchedule, LibrarySong } from '../types'
import { keepUnknownFields } from '../unknown-fields/unknownFieldsStore'

/** The kinds of row that keep other versions, and their tables. */
const TABLES = { song: 'songs', schedule: 'schedules' } as const
export type VersionedType = keyof typeof TABLES

/** The row's identity on every device, from its id here. */
export function uuidOfRow(type: VersionedType, id: number): string | null {
  return (
    getRawDatabase()
      .query<{ uuid: string }, [number]>(
        `SELECT uuid FROM ${TABLES[type]} WHERE id = ?`,
      )
      .get(id)?.uuid ?? null
  )
}

/**
 * The versions kept with a song or program, for its page: where each comes
 * from. Undefined when it has none, as nearly all do.
 */
export function keptVersionsOf(type: VersionedType, id: number) {
  const uuid = uuidOfRow(type, id)
  const versions = uuid ? getOtherVersions(type, uuid) : []
  if (versions.length === 0) return undefined
  return versions.map(({ fields: _, ...version }) => version)
}

/**
 * Marks the row as edited here, later than any version of it, so the
 * choice made of it goes to every device.
 */
function touch(type: VersionedType, uuid: string): void {
  getRawDatabase()
    .query(
      `UPDATE ${TABLES[type]} SET updated_at = max(unixepoch(), updated_at + 1)
        WHERE uuid = ?`,
    )
    .run(uuid)
}

/**
 * Shows a kept version of a song or program, and keeps the one shown until
 * now in its place: the same tap brings it back. False when it isn't kept
 * any more (someone chose on another device).
 */
export async function showOtherVersion(
  type: VersionedType,
  uuid: string,
  versionId: string,
): Promise<boolean> {
  const { deviceId, deviceName } = getSyncState()
  const only = new Set([dirtyKey(type, uuid)])
  const library = await serializeLibrary(deviceId, deviceName, only, only)
  const [row] = type === 'song' ? library.songs : library.schedules
  const versions = getOtherVersions(type, uuid)
  const chosen = versions.find(({ id }) => id === versionId)
  if (!row || !chosen) return false

  const replaced: OtherVersion = {
    id: chosen.id,
    ...chosen.shown,
    shown: { device: chosen.device, savedAt: chosen.savedAt },
    fields: writtenFields(
      JOINABLE_ROWS[type] as JoinableRow,
      row as unknown as Record<string, unknown>,
    ),
  }
  const next = {
    ...row,
    ...chosen.fields,
    otherVersions: versions.map((held) => (held === chosen ? replaced : held)),
  }
  getRawDatabase().transaction(() => {
    if (type === 'song') upsertLibrarySong(next as LibrarySong)
    else upsertLibrarySchedule(next as LibrarySchedule)
    keepUnknownFields(type, next as LibrarySong | LibrarySchedule)
    touch(type, uuid)
  })()
  return true
}

/** Keeps the version that shows: the other one is let go, on every device. */
export function dropOtherVersion(
  type: VersionedType,
  uuid: string,
  versionId: string,
): boolean {
  const versions = getOtherVersions(type, uuid)
  const left = versions.filter(({ id }) => id !== versionId)
  if (left.length === versions.length) return false
  getRawDatabase().transaction(() => {
    touch(type, uuid)
    setOtherVersions(type, uuid, left)
  })()
  return true
}
