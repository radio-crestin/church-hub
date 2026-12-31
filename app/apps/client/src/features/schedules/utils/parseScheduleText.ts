import type { ScheduleItem } from '../types'

export type ParsedItemType =
  | 'song'
  | 'announcement'
  | 'bible_passage'
  | 'versete_tineri'
  | 'scene'
  /** A line that is none of these: the screens show nothing. */
  | 'blank'
  /** An entry the presentation has already, as it is (`itemId`). */
  | 'kept'

export interface ParsedScheduleItem {
  type: ParsedItemType
  content: string
  lineNumber: number
  /** The entry it already is, which stays with all it holds. */
  itemId?: number
  /** A blank screen written with its code, so not a slip. */
  isCoded?: boolean
  songId?: number
  /**
   * The song's gama as written between braces: `Title #12 {Re major} [S]`.
   * Absent when the line has no braces; '' when they are empty.
   */
  keyLine?: string
  /** The `//` lines under it. */
  notes: string[]
}

type ParsedLine = Omit<ParsedScheduleItem, 'lineNumber' | 'notes'>

/** The entries a presentation has, by the line "Edit as text" writes for each. */
export type KnownLines = ReadonlyMap<string, readonly ScheduleItem[]>

const TYPE_MAP: Record<string, ParsedItemType> = {
  SC: 'scene',
  S: 'song',
  C: 'song', // Romanian: Cântec
  A: 'announcement',
  V: 'bible_passage',
  VT: 'versete_tineri',
  B: 'blank',
  G: 'blank', // Romanian: Gol
}

/** "Content [S]", in small or capital letters; a blank screen needs no content. */
const CODED = /^(.*?)\s*\[(SC|S|C|A|VT|V|B|G)\]$/i
/** "Botez.mp4 [#45]": an entry that can't be written as text, by its id. */
const BY_ID = /^(.*?)\s*\[#(\d+)\]$/
/** "Song Title", "Song Title #123", "Song Title #123 {Re major}", "Song Title {}" */
const SONG_CONTENT = /^(.*?)(?:\s+#(\d+))?(?:\s*\{([^{}]*)\})?$/
/** Everything from here on only shows what the entries hold. */
const CONTENT_SEPARATORS = ['---', '--- Schedule Content ---']

function parseSong(content: string): ParsedLine | null {
  const [, title = '', id, keyLine] = content.match(SONG_CONTENT) ?? []
  if (!title.trim()) return null
  return {
    type: 'song',
    content: title.trim(),
    ...(id !== undefined && { songId: Number.parseInt(id, 10) }),
    ...(keyLine !== undefined && { keyLine: keyLine.trim() }),
  }
}

/** One line, already trimmed; whatever it can't read is a blank screen's text. */
function parseLine(line: string): ParsedLine {
  const byId = line.match(BY_ID)
  if (byId) {
    return { type: 'kept', content: byId[1], itemId: Number(byId[2]) }
  }
  const [, content, code] = line.match(CODED) ?? []
  const type = code && TYPE_MAP[code.toUpperCase()]
  if (type === 'blank') return { type, content, isCoded: true }
  if (type === 'song' && content) {
    const song = parseSong(content)
    if (song) return song
  } else if (type && content) {
    return { type, content }
  }
  return { type: 'blank', content: line }
}

const isIgnored = (line: string): boolean =>
  !line || line.startsWith('#') || line.startsWith('//')

/** Whether `line` alone reads back as a blank screen that says `text`. */
export function readsAsBlank(line: string, text: string): boolean {
  if (isIgnored(line) || CONTENT_SEPARATORS.includes(line)) return false
  const { type, content } = parseLine(line)
  return type === 'blank' && content === text
}

/**
 * Reads "Edit as text" line by line. A line with a code is what the code says,
 * a line the presentation has already is that same entry (`known`), one that
 * starts with `//` is a note for the entry above it, and any other line is a
 * blank screen, so nothing typed is lost. Lines starting with # are comments.
 */
export function parseScheduleText(
  text: string,
  known: KnownLines = new Map(),
): ParsedScheduleItem[] {
  const items: ParsedScheduleItem[] = []
  const left = new Map([...known].map(([line, same]) => [line, [...same]]))

  for (const [index, raw] of text.split('\n').entries()) {
    const line = raw.trim()
    if (CONTENT_SEPARATORS.includes(line)) break

    const add = (parsed: ParsedLine, notes: string[] = []) =>
      items.push({ ...parsed, lineNumber: index + 1, notes })

    const same = left.get(line)?.shift()
    if (same) {
      const isBlank = same.slideType === 'blank'
      add({
        type: isBlank ? 'blank' : 'kept',
        content: isBlank ? parseLine(line).content : line,
        itemId: same.id,
      })
    } else if (line.startsWith('//')) {
      const note = line.slice(2).replace(/^ /, '')
      const above = items.at(-1)
      if (above) above.notes.push(note)
      // Nothing above it to be a note for: a blank screen says it.
      else add({ type: 'blank', content: '' }, [note])
    } else if (!isIgnored(line)) {
      add(parseLine(line))
    }
  }

  return items
}

/** The note an entry is saved with, or a blank screen's text; null for none. */
export function noteOf(item: ParsedScheduleItem): string | null {
  const lines =
    item.type === 'blank' && item.content
      ? [item.content, ...item.notes]
      : item.notes
  return lines.join('\n').trim() || null
}
