import { decodeHtmlEntities } from '~/utils/decodeHtmlEntities'
import { removeHtmlTags } from '~/utils/removeHtmlTags'
import { blankScreenLines } from './blankScreenLines'
import { noteLines } from './noteLines'
import type { KnownLines } from './parseScheduleText'
import { scheduleItemName } from './scheduleItemName'
import { expandSongSlidesWithChoruses } from '../../songs/utils/expandSongSlides'
import { isBlankScreen } from '../notes/utils/isBlankScreen'
import type { ScheduleItem } from '../types'

/** The codes a line ends with that differ by language: [S] or [C], [B] or [G]. */
export interface TextCodes {
  song: string
  blank: string
}

const ENGLISH_CODES: TextCodes = { song: 'S', blank: 'B' }

/**
 * The line that stands for an entry. One that can't be said in text (music, a
 * video, slides, …) is named by its id, so saving the text keeps it.
 */
function itemLine(item: ScheduleItem, codes: TextCodes): string {
  if (item.itemType === 'song' && item.song) {
    return `${item.song.title} #${item.song.id} {${item.keyLine ?? ''}} [${codes.song}]`
  }
  const coded =
    item.itemType === 'bible_passage'
      ? passageLine(item)
      : item.itemType === 'slide'
        ? slideLine(item)
        : null
  return coded ?? `${scheduleItemName(item)} [#${item.id}]`.trim()
}

function passageLine(item: ScheduleItem): string | null {
  // Without the translation ("Ioan 3:16 - VDCC" -> "Ioan 3:16")
  const reference = item.biblePassageReference
    ?.replace(/\s*-\s*[A-Z]+$/, '')
    .trim()
  return reference ? `${reference} [V]` : null
}

function slideLine(item: ScheduleItem): string | null {
  if (item.slideType === 'scene') {
    return item.obsSceneName ? `${item.obsSceneName} [SC]` : null
  }
  const plainText = stripHtml(item.slideContent || '')
  if (item.slideType === 'versete_tineri') {
    if (item.verseteTineriEntries.length > 0) {
      return `${item.verseteTineriEntries.map(readingLine).join(', ')} [VT]`
    }
    // Readings kept as a slide's text (an old format).
    const vtData = extractVerseteTineriData(item.slideContent || '')
    if (vtData) return `${vtData.personName} - ${vtData.reference} [VT]`
    const reference = extractBibleReference(item.slideContent || '')
    if (reference) return `${reference} [V]`
  }
  return plainText ? `${plainText} [A]` : null
}

const linesOf = (item: ScheduleItem, codes: TextCodes): string[] =>
  isBlankScreen(item)
    ? blankScreenLines(item.note, codes.blank)
    : [itemLine(item, codes), ...noteLines(item.note)]

/** The presentation's entries by their lines, to tell one that stays as it is. */
export function knownLines(
  items: ScheduleItem[],
  codes: TextCodes,
): KnownLines {
  const known = new Map<string, ScheduleItem[]>()
  for (const item of items) {
    const [line] = linesOf(item, codes)
    known.set(line, [...(known.get(line) ?? []), item])
  }
  return known
}

/**
 * A presentation as text to edit: a line for each entry, its note under it.
 * An empty one shows `formatHelpLines` instead, as comments.
 */
export function generateScheduleText(
  items: ScheduleItem[],
  {
    formatHelpLines = [],
    codes = ENGLISH_CODES,
  }: { formatHelpLines?: string[]; codes?: TextCodes } = {},
): string {
  const lines: string[] = []

  // Only show format help when the schedule is empty
  if (items.length === 0 && formatHelpLines.length > 0) {
    lines.push(...formatHelpLines.map((line) => `# ${line}`), '')
  }

  for (const item of items) lines.push(...linesOf(item, codes))

  // Add reference section with full content (ignored by parser)
  if (items.length > 0) {
    const referenceLines = generateReferenceSection(items)
    if (referenceLines.length > 0) {
      lines.push('')
      lines.push('--- Schedule Content ---')
      lines.push('')
      lines.push(...referenceLines)
      lines.push('')
      lines.push('--- End Schedule Content ---')
    }
  }

  return lines.join('\n')
}

/**
 * Generate a read-only reference section showing the full content of each item
 */
function generateReferenceSection(items: ScheduleItem[]): string[] {
  const lines: string[] = []

  for (const item of items) {
    if (item.itemType === 'song' && item.song) {
      lines.push(
        item.keyLine ? `${item.song.title} (${item.keyLine})` : item.song.title,
      )
      const expandedSlides = expandSongSlidesWithChoruses(item.slides)
      for (const slide of expandedSlides) {
        const text = stripHtml(slide.content)
        if (text) {
          const label = slide.label ? ` (${slide.label})` : ''
          lines.push(`  ${text.replace(/\n/g, ' / ')}${label}`)
        }
      }
      lines.push('')
    } else if (item.itemType === 'bible_passage') {
      if (item.biblePassageReference) {
        lines.push(item.biblePassageReference)
      }
      for (const verse of item.biblePassageVerses) {
        lines.push(`  ${verse.reference}: ${verse.text}`)
      }
      lines.push('')
    } else if (
      item.itemType === 'slide' &&
      item.slideType === 'versete_tineri'
    ) {
      for (const entry of item.verseteTineriEntries) {
        lines.push(readingLine(entry))
        if (entry.text) {
          lines.push(`  ${entry.text}`)
        }
      }
      lines.push('')
    } else if (item.itemType === 'slide' && item.slideType === 'announcement') {
      const plainText = stripHtml(item.slideContent || '')
      if (plainText) {
        lines.push(plainText)
        lines.push('')
      }
    }
  }

  return lines
}

/**
 * Strip HTML tags from content
 */
function stripHtml(html: string): string {
  // Remove HTML tags and decode entities
  return decodeHtmlEntities(removeHtmlTags(html, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Try to extract Bible reference from slide content
 * Looks for patterns like "Ioan 3:16" or "Psalm 23:1-6"
 */
function extractBibleReference(html: string): string | null {
  const plainText = stripHtml(html)

  // Pattern for Bible references: Book Chapter:Verse(-Verse)?
  // Supports Romanian book names with diacritics
  const referencePattern =
    /(\d?\s*[a-zA-ZăâîșțĂÂÎȘȚ]+)\s+(\d+)\s*[:.,]\s*(\d+)(?:\s*[-–—]\s*(?:(\d+)\s*[:.,]\s*)?(\d+))?/i

  const match = plainText.match(referencePattern)
  if (match) {
    return match[0].trim()
  }

  return null
}

/**
 * Try to extract person name and Bible reference from versete_tineri content
 * Format: "PersonName - Reference" (e.g., "Ion Popescu - Ioan 3:16")
 */
function extractVerseteTineriData(
  html: string,
): { personName: string; reference: string } | null {
  const plainText = stripHtml(html)

  // Try to find pattern: Name - Reference
  // Match text before " - " as name, and Bible reference after
  const vtPattern =
    /^(.+?)\s*[-–—]\s*(\d?\s*[a-zA-ZăâîșțĂÂÎȘȚ]+\s+\d+\s*[:.,]\s*\d+(?:\s*[-–—]\s*(?:\d+\s*[:.,]\s*)?\d+)?)/i

  const match = plainText.match(vtPattern)
  if (match) {
    return {
      personName: match[1].trim(),
      reference: match[2].trim(),
    }
  }

  return null
}

/** A reading in text: "Ana - Ioan 3:16", or the reference alone when nobody is named. */
function readingLine(entry: { personName: string; reference: string }): string {
  return entry.personName.trim()
    ? `${entry.personName} - ${entry.reference}`
    : entry.reference
}
