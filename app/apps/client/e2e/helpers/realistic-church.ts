import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/**
 * A church the size of a real one, in the bucket: the library a new PC
 * starts with (default-songs.json, ~26,000 songs and their slides), its
 * categories, a year of Sunday programs and two users, written through the
 * sync service as a PC's first upload would (1,000 changes a request).
 */

const SONGS_FIXTURE = fileURLToPath(
  new URL(
    '../../../server/src/db/fixtures/default-songs.json',
    import.meta.url,
  ),
)
/** The service's limit (churchhub-backend parseChanges.ts). */
const CHANGES_PER_REQUEST = 1000
const PROGRAMS = 52
const SONGS_PER_PROGRAM = 8

interface FixtureSong {
  title: string
  categoryName: string | null
  slides: { content: string; label: string | null; sortOrder: number }[]
  [field: string]: unknown
}

export interface Change {
  type: string
  uuid: string
  op: 'upsert'
  author: null
  baseVersion: number
  data: Record<string, unknown>
}

const now = () => Math.floor(Date.now() / 1000)

function change(type: string, data: Record<string, unknown>): Change {
  const uuid = randomUUID()
  return {
    type,
    uuid,
    op: 'upsert',
    author: null,
    baseVersion: 0,
    data: { uuid, createdAt: now(), updatedAt: now(), ...data },
  }
}

/** A role of the church's own (not a system one), with `permissions`. */
export const churchRole = (
  name: string,
  permissions: string[],
  data: Record<string, unknown> = {},
) => change('role', { name, isSystem: 0, permissions, ...data })

export const churchUser = (name: string, data: Record<string, unknown>) =>
  change('user', {
    name,
    isActive: 1,
    isSuperAdmin: 0,
    roleUuid: null,
    email: '',
    permissions: [],
    ...data,
  })

/**
 * What a PC sends for a song it never presented, keyed or edited by hand
 * (serializeLibrary.ts): the fixture keeps none of that (1f59998cf).
 */
const UNUSED_SONG = {
  keyLine: null,
  presentationCount: 0,
  lastPresentedAt: null,
  lastManualEdit: null,
}

function songChanges(songs: FixtureSong[], categories: Map<string, string>) {
  return songs.map(({ categoryName, slides, ...song }) =>
    change('song', {
      ...UNUSED_SONG,
      ...song,
      categoryUuid: categoryName
        ? (categories.get(categoryName) ?? null)
        : null,
      groupUuid: null,
      tagUuids: [],
      slides: slides.map((slide) => ({
        chords: null,
        notes: null,
        styleOverrides: null,
        ...slide,
      })),
    }),
  )
}

function programChanges(songs: Change[]) {
  return Array.from({ length: PROGRAMS }, (_, week) =>
    change('schedule', {
      title: `Duminică, săptămâna ${week + 1}`,
      description: null,
      items: Array.from({ length: SONGS_PER_PROGRAM }, (_, n) => ({
        itemType: 'song',
        songUuid: songs[(week * SONGS_PER_PROGRAM + n) * 37]?.uuid ?? null,
        slideType: null,
        slideContent: null,
        biblePassageReference: null,
        biblePassageTranslation: null,
        obsSceneName: null,
        sortOrder: n,
        bibleVerses: [],
        verseteTineri: [],
      })),
    }),
  )
}

export interface RealisticChurch {
  songCount: number
  /** A song every program starts with: its title, to open it. */
  firstSongTitle: string
  /** That song as it was written, to change it elsewhere later. */
  firstSong: Change
}

/**
 * Writes the church's library through `send` (a POST of a batch of changes
 * to the church), the users first, then the categories, songs and programs.
 */
export async function seedRealisticChurch(
  send: (changes: Change[]) => Promise<void>,
  users: Change[],
  { songLimit = Number.POSITIVE_INFINITY } = {},
): Promise<RealisticChurch> {
  const fixture = (
    JSON.parse(readFileSync(SONGS_FIXTURE, 'utf8')) as FixtureSong[]
  ).slice(0, songLimit)
  const names = [
    ...new Set(fixture.map((song) => song.categoryName).filter(Boolean)),
  ] as string[]
  const categories = names.map((name, priority) =>
    change('song_category', { name, priority, isHidden: 0 }),
  )
  const categoryUuids = new Map(
    categories.map((category) => [category.data.name as string, category.uuid]),
  )
  const songs = songChanges(fixture, categoryUuids)
  const all = [...users, ...categories, ...songs, ...programChanges(songs)]
  for (let at = 0; at < all.length; at += CHANGES_PER_REQUEST) {
    await send(all.slice(at, at + CHANGES_PER_REQUEST))
  }
  return {
    songCount: songs.length,
    firstSongTitle: fixture[0].title,
    firstSong: songs[0],
  }
}

/** `song` as another device changes it: a new title, on its `version`. */
export function songChangedElsewhere(
  song: Change,
  version: number,
  title: string,
) {
  return {
    ...song,
    baseVersion: version,
    data: { ...song.data, title, updatedAt: now() },
  }
}
