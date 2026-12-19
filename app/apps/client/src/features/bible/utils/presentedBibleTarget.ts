import type { PresentationState } from '~/features/presentation/types'
import type { BibleBook } from '../types'

export interface PresentedBibleTarget {
  translationId: number
  bookId: number
  bookName: string
  chapter: number
  verseIndex: number
}

/**
 * Where the projector is right now, in the terms the Bible page navigates by.
 *
 * A single verse and a program's passage are the same thing wearing two
 * shapes: the passage keeps its verses in a list and may not know the book's
 * id. Both are flattened here so the page treats them alike — which is what
 * makes it walk along with a program being run, not only with verses
 * presented from the page itself.
 */
export function presentedBibleTarget(
  temporaryContent: PresentationState['temporaryContent'] | undefined,
  primaryBooks: BibleBook[],
): PresentedBibleTarget | null {
  if (temporaryContent?.type === 'bible') {
    const data = temporaryContent.data
    return {
      translationId: data.translationId,
      bookId: data.bookId,
      bookName: data.bookName,
      chapter: data.chapter,
      verseIndex: data.currentVerseIndex,
    }
  }
  if (temporaryContent?.type === 'bible_passage') {
    const data = temporaryContent.data
    const verse = data.verses[data.currentVerseIndex]
    if (!verse) return null
    // A program's passage carries the book by name; the id is resolved the
    // same way clicking that row resolves it.
    const bookId =
      data.bookId ??
      primaryBooks.find((book) => book.bookName === data.bookName)?.id
    if (bookId === undefined) return null
    return {
      translationId: data.translationId,
      bookId,
      bookName: data.bookName,
      // Passage verses carry no chapter of their own, so a passage is read
      // from the chapter it starts in.
      chapter: data.startChapter,
      verseIndex: verse.verse - 1,
    }
  }
  return null
}

/** The live verse (hidden counts as not live). */
export function verseOnScreenOf(
  presentationState: PresentationState | undefined,
  primaryBooks: BibleBook[],
): PresentedBibleTarget | null {
  if (presentationState?.isHidden ?? true) return null
  return presentedBibleTarget(presentationState?.temporaryContent, primaryBooks)
}
