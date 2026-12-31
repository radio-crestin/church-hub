import type { SyncEntityType } from '../../../db/schema/sync'
import { playedBy } from '../join-edits/joinableRows'
import type { NameOf } from '../join-edits/placeInBase'
import type {
  LibraryBibleBookmark,
  LibraryBibleVerse,
  LibraryBookmarkNote,
  LibraryCategory,
  LibraryChordChoice,
  LibraryChordVersion,
  LibraryGroup,
  LibraryPlaylist,
  LibraryPlaylistItem,
  LibraryRole,
  LibrarySchedule,
  LibraryScheduleItem,
  LibrarySchedulePlayback,
  LibrarySetting,
  LibrarySlide,
  LibrarySong,
  LibrarySongBookmark,
  LibraryTag,
  LibraryUser,
  LibraryVerseteTineriEntry,
} from '../types'

/** A synced row, or a part of one, as it is sent. */
export type Fields = Record<string, unknown>

/** The fields this version of the app knows of a kind of row or part. */
export type Shape = Readonly<Record<string, Field>>

/** A field that holds parts of the row, with fields of their own. */
export interface PartsField {
  /** Older versions leave it out. */
  isLater?: boolean
  parts: Shape
  /** A list of parts, and what tells one from another; else one object. */
  list?: {
    /** What names a part on every device (the song it plays), if anything. */
    nameOf: NameOf<object>
    /** Fields that differ only between two different parts. */
    kind?: readonly string[]
  }
}

/**
 * `always`: every version that syncs writes it. `later`: added since, so
 * older versions leave it out. `own`: about who wrote the row, never taken
 * from another copy of it.
 */
export type Field = 'always' | 'later' | 'own' | PartsField

type FieldsOf<T> = Readonly<Record<keyof T, Field>>

const ROW = {
  uuid: 'always',
  createdAt: 'always',
  updatedAt: 'always',
  modifiedByDevice: 'own',
} as const

const unnamed: NameOf<object> = () => null

const slide: FieldsOf<LibrarySlide> = {
  content: 'always',
  chords: 'always',
  label: 'always',
  notes: 'always',
  styleOverrides: 'always',
  sortOrder: 'always',
}

const song: FieldsOf<LibrarySong> = {
  ...ROW,
  title: 'always',
  categoryUuid: 'always',
  groupUuid: 'always',
  sourceFilename: 'always',
  author: 'always',
  copyright: 'always',
  ccli: 'always',
  tempo: 'always',
  timeSignature: 'always',
  theme: 'always',
  altTheme: 'always',
  hymnNumber: 'always',
  keyLine: 'always',
  presentationOrder: 'always',
  alternateTitles: 'later',
  background: 'later',
  tagUuids: 'later',
  otherVersions: 'later',
  presentationCount: 'always',
  lastPresentedAt: 'always',
  lastManualEdit: 'always',
  slides: { parts: slide, list: { nameOf: unnamed } },
}

const category: FieldsOf<LibraryCategory> = {
  ...ROW,
  name: 'always',
  priority: 'always',
  isHidden: 'always',
}

const group: FieldsOf<LibraryGroup> = {
  ...ROW,
  canonicalTitle: 'always',
  primarySongUuid: 'always',
}

const bibleVerse: FieldsOf<LibraryBibleVerse> = {
  verseId: 'always',
  reference: 'always',
  text: 'always',
  sortOrder: 'always',
}

const verseteTineriEntry: FieldsOf<LibraryVerseteTineriEntry> = {
  personName: 'always',
  translationId: 'always',
  bookCode: 'always',
  bookName: 'always',
  reference: 'always',
  text: 'always',
  startChapter: 'always',
  startVerse: 'always',
  endChapter: 'always',
  endVerse: 'always',
  sortOrder: 'always',
}

const scheduleItem: FieldsOf<LibraryScheduleItem> = {
  itemType: 'always',
  songUuid: 'always',
  slideType: 'always',
  slideContent: 'always',
  biblePassageReference: 'always',
  biblePassageTranslation: 'always',
  obsSceneName: 'always',
  note: 'later',
  itemConfig: 'later',
  childScheduleUuid: 'later',
  advanceSeconds: 'later',
  isSung: 'later',
  sungAt: 'later',
  sortOrder: 'always',
  bibleVerses: { parts: bibleVerse, list: { nameOf: unnamed } },
  verseteTineri: { parts: verseteTineriEntry, list: { nameOf: unnamed } },
}

const playback: FieldsOf<LibrarySchedulePlayback> = {
  autoplaySeconds: 'later',
  autoplayByText: 'later',
  loop: 'later',
  musicVolume: 'later',
  startOnAppStart: 'later',
  startTrigger: 'later',
  stopTrigger: 'later',
}

const schedule: FieldsOf<LibrarySchedule> = {
  ...ROW,
  title: 'always',
  description: 'always',
  playback: { isLater: true, parts: playback },
  otherVersions: 'later',
  items: {
    parts: scheduleItem,
    list: { nameOf: playedBy, kind: ['itemType', 'slideType'] },
  },
}

const tag: FieldsOf<LibraryTag> = {
  ...ROW,
  name: 'always',
  sortOrder: 'always',
}

const songBookmark: FieldsOf<LibrarySongBookmark> = {
  ...ROW,
  songUuid: 'always',
  songTitle: 'later',
  sortOrder: 'always',
  isSung: 'always',
  sungAt: 'always',
}

const bookmarkNote: FieldsOf<LibraryBookmarkNote> = {
  ...ROW,
  content: 'always',
  sortOrder: 'always',
}

const bibleBookmark: FieldsOf<LibraryBibleBookmark> = {
  ...ROW,
  translationAbbreviation: 'always',
  bookCode: 'always',
  bookName: 'always',
  chapter: 'always',
  verse: 'always',
  reference: 'always',
  text: 'always',
  markdown: 'always',
  sortOrder: 'always',
}

const playlistItem: FieldsOf<LibraryPlaylistItem> = {
  path: 'always',
  title: 'always',
  artist: 'always',
  duration: 'always',
  sortOrder: 'always',
}

const playlist: FieldsOf<LibraryPlaylist> = {
  ...ROW,
  name: 'always',
  description: 'always',
  items: {
    parts: playlistItem,
    list: { nameOf: (item) => (item as LibraryPlaylistItem).path },
  },
}

const setting: FieldsOf<LibrarySetting> = { ...ROW, value: 'always' }

const role: FieldsOf<LibraryRole> = {
  ...ROW,
  name: 'always',
  isSystem: 'always',
  permissions: 'always',
}

const user: FieldsOf<LibraryUser> = {
  ...ROW,
  name: 'always',
  isActive: 'always',
  isSuperAdmin: 'always',
  roleUuid: 'always',
  permissions: 'always',
  email: 'later',
}

const chordVersion: FieldsOf<LibraryChordVersion> = {
  ...ROW,
  songUuid: 'always',
  songTitle: 'later',
  ownerUuid: 'always',
  name: 'always',
  slides: {
    parts: { content: 'always', chords: 'always' },
    list: { nameOf: unnamed },
  },
}

const chordChoice: FieldsOf<LibraryChordChoice> = {
  ...ROW,
  userUuid: 'always',
  songUuid: 'always',
  songTitle: 'later',
  chordVersionUuid: 'always',
}

/**
 * What this version knows of every synced row. The compiler asks for a new
 * field here once types.ts has it; mark it `later`: the versions before it
 * don't send it (docs/sync-format.md).
 */
export const SHAPES: Readonly<Record<SyncEntityType, Shape>> = {
  song,
  song_category: category,
  song_group: group,
  schedule,
  song_tag: tag,
  song_bookmark: songBookmark,
  song_bookmark_note: bookmarkNote,
  bible_bookmark: bibleBookmark,
  bible_bookmark_note: bookmarkNote,
  music_playlist: playlist,
  setting,
  role,
  user,
  chord_version: chordVersion,
  user_chord_choice: chordChoice,
}

/** The field as one that holds parts, or null for a plain one. */
export const partsOf = (field: Field | undefined): PartsField | null =>
  typeof field === 'object' ? field : null

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The parts `value` holds for a field of parts: a list's, or the one object. */
export function partsIn(field: PartsField, value: unknown): Fields[] | null {
  if (field.list) {
    return Array.isArray(value) && value.every(isFields) ? value : null
  }
  return isFields(value) ? [value] : null
}

/** `parts` back as the field holds them. */
export const asHeld = (field: PartsField, parts: Fields[]): unknown =>
  field.list ? parts : parts[0]
