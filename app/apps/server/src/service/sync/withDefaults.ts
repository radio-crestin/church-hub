import type { LibraryAggregate } from './types'
import type { SyncEntityType } from '../../db/schema/sync'

type Fields = Record<string, unknown>

/**
 * What a record's NOT NULL columns hold when its writer left them out (an
 * older version, another device), as the columns' own defaults: a song
 * without `presentationCount` failed its NOT NULL on every cycle and held
 * the sync back. Lists default to empty. Fields with no default (a title,
 * a name, a slide's text) stay missing: the apply leaves that row out.
 */
const DEFAULTS: Record<SyncEntityType, Fields> = {
  song: { presentationCount: 0, slides: [] },
  song_category: { priority: 1, isHidden: 0 },
  song_group: {},
  schedule: { items: [] },
  song_tag: { sortOrder: 0 },
  song_bookmark: { sortOrder: 0, isSung: 0 },
  song_bookmark_note: { sortOrder: 0 },
  bible_bookmark: { sortOrder: 0 },
  bible_bookmark_note: { sortOrder: 0 },
  music_playlist: { items: [] },
  setting: {},
  role: { isSystem: 0, permissions: [] },
  user: { isActive: 1, isSuperAdmin: 0, permissions: [] },
  chord_version: { slides: [] },
  user_chord_choice: {},
}

const ITEM_DEFAULTS: Fields = {
  sortOrder: 0,
  bibleVerses: [],
  verseteTineri: [],
}

const isMissing = (value: unknown) => value === undefined || value === null

/** `fields` with `defaults` where it has nothing (undefined or null). */
function filled(fields: Fields, defaults: Fields): Fields {
  const result = { ...fields }
  for (const [key, value] of Object.entries(defaults)) {
    if (isMissing(result[key])) result[key] = value
  }
  return result
}

/**
 * A list's entries, each with its place as its sort order if it has none
 * (anything but a list of objects: none).
 */
const inOrder = (entries: unknown, defaults: Fields = {}): Fields[] =>
  Array.isArray(entries)
    ? entries
        .filter((entry) => typeof entry === 'object' && entry !== null)
        .map((entry, index) =>
          filled(entry as Fields, { ...defaults, sortOrder: index }),
        )
    : []

/** What the merge counts with: anything but a number there reads as missing. */
const NUMBERS = [
  'createdAt',
  'updatedAt',
  'presentationCount',
  'lastPresentedAt',
  'lastManualEdit',
]

/** The record without what isn't of the kind the merge works with. */
function readable(record: Fields): Fields {
  const fields = { ...record }
  for (const name of NUMBERS) {
    if (!isMissing(fields[name]) && !Number.isFinite(fields[name])) {
      delete fields[name]
    }
  }
  if (Array.isArray(fields.otherVersions)) {
    fields.otherVersions = fields.otherVersions.filter(
      (held) => typeof held?.id === 'string',
    )
  } else delete fields.otherVersions
  return fields
}

/**
 * A remote record of `entityType` with its missing fields defaulted, its
 * times too (now, or each other): what every device then applies alike.
 */
export function withDefaults(
  entityType: SyncEntityType,
  record: LibraryAggregate,
): LibraryAggregate {
  const fields = filled(
    readable(record as unknown as Fields),
    DEFAULTS[entityType],
  ) as Fields
  const now = Math.floor(Date.now() / 1000)
  fields.updatedAt ??= fields.createdAt ?? now
  fields.createdAt ??= fields.updatedAt
  if (entityType === 'song') fields.slides = inOrder(fields.slides)
  if (entityType === 'schedule') {
    fields.items = inOrder(fields.items, ITEM_DEFAULTS).map((item) => ({
      ...item,
      bibleVerses: inOrder(item.bibleVerses),
      verseteTineri: inOrder(item.verseteTineri, { personName: '' }),
    }))
  }
  return fields as unknown as LibraryAggregate
}
