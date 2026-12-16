import type { BibleProposalTarget, ProposalVerse } from './types'
import { getVerseRange, getVersesAcrossChapters } from '../bible'

type Passage = Pick<
  BibleProposalTarget,
  | 'translationId'
  | 'bookCode'
  | 'startChapter'
  | 'startVerse'
  | 'endChapter'
  | 'endVerse'
>

/** A passage's verses, in order; empty when the translation lacks them. */
export function passageVerses(passage: Passage): ProposalVerse[] {
  const verses =
    passage.startChapter === passage.endChapter
      ? getVerseRange(
          passage.translationId,
          passage.bookCode,
          passage.startChapter,
          passage.startVerse,
          passage.endVerse,
        )
      : getVersesAcrossChapters(
          passage.translationId,
          passage.bookCode,
          passage.startChapter,
          passage.startVerse,
          passage.endChapter,
          passage.endVerse,
        )
  return verses.map(({ id, chapter, verse, text }) => ({
    verseId: id,
    chapter,
    verse,
    text,
  }))
}
