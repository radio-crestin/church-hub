import type { EntityType } from '../types'
import type { ReadPart, ReadView } from './readView'

type Row = Record<string, unknown>

/** The part each kind of row belongs to; roles, users and settings: below. */
const PART_OF: Partial<Record<EntityType, ReadPart>> = {
  song: 'songs',
  song_category: 'songs',
  song_group: 'songs',
  song_tag: 'songs',
  song_bookmark: 'songs',
  song_bookmark_note: 'songs',
  chord_version: 'songs',
  user_chord_choice: 'songs',
  bible_bookmark: 'bible',
  bible_bookmark_note: 'bible',
  schedule: 'programs',
  music_playlist: 'music',
}

/**
 * The settings a page needs without the settings permission: the menu
 * (everyone's, as on the PC), the words the song search takes as the same,
 * the reading speed of verses, the screens' links.
 */
const SETTING_PART: Record<string, ReadPart | 'everyone'> = {
  sidebar_configuration: 'everyone',
  search_synonyms: 'songs',
  bible_reading_speed: 'bible',
  screen_links: 'screens',
}

/** Whether the view holds rows of this kind and id at all (a kind it doesn't know: no). */
export function mayRead(view: ReadView, type: EntityType, uuid: string): boolean {
  if (view.whole) return true
  if (type === 'user') return true
  if (type === 'song' && view.programSongs?.has(uuid)) return true
  if (type === 'role') return uuid === view.roleId || view.parts.has('people')
  if (type === 'setting') {
    const part = SETTING_PART[uuid]
    return part === 'everyone' || view.parts.has('settings') || (part !== undefined && view.parts.has(part))
  }
  const part = PART_OF[type]
  return part !== undefined && view.parts.has(part)
}

/**
 * Another person's account, as anyone in the church sees it: a name on what
 * they made, and on their messages for who chats too.
 */
const nameOnly = (user: Row, mayChat: boolean): Row => ({
  uuid: user.uuid,
  name: user.name,
  isActive: user.isActive,
  isSuperAdmin: 0,
  roleUuid: null,
  permissions: mayChat ? ['chat.use'] : [],
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
})

/**
 * A program without its items' notes, those of the versions kept with it
 * included. The field is left out, which says "not told", never "empty".
 */
function withoutNotes(program: Row): Row {
  const items = program.items as Row[] | undefined
  const versions = program.otherVersions as { fields?: Row }[] | undefined
  return {
    ...program,
    ...(items && { items: items.map(({ note: _, ...item }) => item) }),
    ...(versions && {
      otherVersions: versions.map((version) => ({
        ...version,
        fields: withoutNotes(version.fields ?? {}),
      })),
    }),
  }
}

/** The row as the view shows it; null when it holds none of it. */
export function readableRow(view: ReadView, type: EntityType, uuid: string, row: Row): Row | null {
  if (!mayRead(view, type, uuid)) return null
  if (type === 'schedule' && !view.parts.has('programNotes')) return withoutNotes(row)
  const own = uuid === view.userId
  return type === 'user' && !own && !view.parts.has('people') ? nameOnly(row, view.mayChat(uuid)) : row
}
