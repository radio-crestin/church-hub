import { toPlainText } from '../../../../utils/toPlainText'
import { findPassageByText } from '../../../bible/findPassageByText'
import type {
  PresentationState,
  VerseteTineriEntry,
} from '../../../presentation/types'

export interface PresentedVerse {
  chapter: number
  verse: number
  text: string
}

/** A song, or Bible verses known only as one text, shown on the screens. */
interface PresentedText {
  kind: 'song' | 'verse'
  /** Same key: the same song or passage (a song's slides are one item). */
  key: string
  title: string
  text: string
}

/** Bible verses shown on the screens, one after the other in the Bible. */
export interface PresentedVerses {
  kind: 'verse'
  /** Same key: the same passage, or single verses of the same chapter. */
  key: string
  bookCode: string
  bookName: string
  verses: PresentedVerse[]
}

/** What the description and the timeline can list. */
export type PresentedItem = PresentedText | PresentedVerses

/** The numbers restart with each chapter: a lower one begins the next. */
function withChapters(
  verses: { verse: number; text: string }[],
  startChapter: number,
): PresentedVerse[] {
  let chapter = startChapter
  let previous = 0
  return verses.map(({ verse, text }) => {
    if (verse <= previous) chapter++
    previous = verse
    return { chapter, verse, text: toPlainText(text) }
  })
}

function fromEntry(entry: VerseteTineriEntry): PresentedItem {
  const { bookCode, startChapter, startVerse, endChapter, endVerse } = entry
  const key = `passage:${bookCode}:${startChapter}:${startVerse}-${endChapter}:${endVerse}`
  const isOneVerse = startChapter === endChapter && startVerse === endVerse
  const verses = isOneVerse
    ? [{ chapter: startChapter, verse: startVerse, text: entry.text }]
    : findPassageByText(entry, entry.text)
  if (!verses) {
    return {
      kind: 'verse',
      key,
      title: toPlainText(entry.reference),
      text: toPlainText(entry.text),
    }
  }
  return {
    kind: 'verse',
    key,
    bookCode,
    bookName: toPlainText(entry.bookName),
    verses: verses.map(({ chapter, verse, text }) => ({
      chapter,
      verse,
      text: toPlainText(text),
    })),
  }
}

/**
 * What the screens show, as a description item; null for what the
 * description doesn't list (nothing, hidden, announcements, scenes).
 */
export function toPresentedItem(
  state: PresentationState,
): PresentedItem | null {
  const content = state.temporaryContent
  if (!state.isPresenting || state.isHidden || !content) return null

  switch (content.type) {
    case 'song': {
      const { songId, title, slides } = content.data
      // Choruses repeat in the expanded slides: each slide once.
      const unique = [...new Map(slides.map((s) => [s.id, s])).values()]
      return {
        kind: 'song',
        key: `song:${songId}`,
        title: toPlainText(title),
        text: unique.map((s) => toPlainText(s.content)).join('\n\n'),
      }
    }
    case 'bible': {
      const { bookCode, bookName, chapter, currentVerseIndex, text } =
        content.data
      return {
        kind: 'verse',
        key: `chapter:${bookCode}:${chapter}`,
        bookCode,
        bookName: toPlainText(bookName),
        verses: [
          { chapter, verse: currentVerseIndex + 1, text: toPlainText(text) },
        ],
      }
    }
    case 'bible_passage': {
      const { bookCode, bookName, startChapter, startVerse } = content.data
      const { endChapter, endVerse, verses } = content.data
      return {
        kind: 'verse',
        key: `passage:${bookCode}:${startChapter}:${startVerse}-${endChapter}:${endVerse}`,
        bookCode,
        bookName: toPlainText(bookName),
        verses: withChapters(verses, startChapter),
      }
    }
    case 'versete_tineri': {
      const entry = content.data.entries[content.data.currentEntryIndex]
      return entry ? fromEntry(entry) : null
    }
    default:
      return null
  }
}
