import { ProposalError } from './ProposalError'
import { passageReference } from './passageReference'
import { passageVerses } from './passageVerses'
import {
  type BibleProposalTarget,
  PROPOSAL_MAX_VERSES,
  type ProposalTarget,
  type SongProposalTarget,
} from './types'
import { toPlainText } from '../../utils/toPlainText'
import { getBookByCode, getTranslationById } from '../bible'
import { presentedSongSlides } from '../presentation/presentedSongSlides'
import { getSongById } from '../songs'

/** What a proposal shows: its target, its title and a song slide's line. */
export interface ResolvedTarget {
  target: ProposalTarget
  title: string
  detail: string | null
}

const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0

const isPositive = (value: unknown): value is number =>
  isCount(value) && value > 0

/**
 * A request's target checked against the library: the song and its slide,
 * or the passage in its translation (at most 50 verses).
 * @throws ProposalError 400 for a malformed target, 404 for a missing one
 */
export function resolveProposalTarget(input: unknown): ResolvedTarget {
  const target = input as Record<string, unknown> | null
  if (target?.kind === 'song') return resolveSong(target)
  if (target?.kind === 'bible') return resolveBible(target)
  throw new ProposalError(400, 'target.kind must be song or bible')
}

function resolveSong(input: Record<string, unknown>): ResolvedTarget {
  const { songId, slideIndex = null } = input
  if (!isPositive(songId) || (slideIndex !== null && !isCount(slideIndex))) {
    throw new ProposalError(
      400,
      'A song needs songId and an optional slideIndex',
    )
  }
  const song = getSongById(songId)
  if (!song) throw new ProposalError(404, 'Song not found')
  const target: SongProposalTarget = { kind: 'song', songId, slideIndex }
  return { target, title: song.title, detail: slideLine(songId, slideIndex) }
}

function slideLine(songId: number, slideIndex: number | null): string | null {
  if (slideIndex === null) return null
  const slide = presentedSongSlides(songId)[slideIndex]
  if (!slide) throw new ProposalError(404, 'Slide not found')
  return toPlainText(slide.content).split('\n')[0]?.trim() || null
}

function resolveBible(input: Record<string, unknown>): ResolvedTarget {
  const { translationId, bookCode, startChapter, startVerse } = input
  const { endChapter = startChapter, endVerse = startVerse } = input
  if (
    !isPositive(translationId) ||
    typeof bookCode !== 'string' ||
    !isPositive(startChapter) ||
    !isPositive(startVerse) ||
    !isPositive(endChapter) ||
    !isPositive(endVerse)
  ) {
    throw new ProposalError(
      400,
      'A passage needs translationId, bookCode, startChapter and startVerse',
    )
  }
  if (isBackwards(startChapter, startVerse, endChapter, endVerse)) {
    throw new ProposalError(400, 'A passage ends after it starts')
  }
  const translation = getTranslationById(translationId)
  const book = translation && getBookByCode(translationId, bookCode)
  if (!translation || !book) throw new ProposalError(404, 'Book not found')
  const passage = {
    translationId,
    bookCode: book.bookCode,
    startChapter,
    startVerse,
    endChapter,
    endVerse,
  }
  const verses = passageVerses(passage)
  if (verses.length === 0) throw new ProposalError(404, 'Verses not found')
  if (verses.length > PROPOSAL_MAX_VERSES) {
    throw new ProposalError(400, `At most ${PROPOSAL_MAX_VERSES} verses`)
  }
  const target: BibleProposalTarget = {
    kind: 'bible',
    ...passage,
    translationAbbreviation: translation.abbreviation,
    bookName: book.bookName,
  }
  return { target, title: passageReference(target), detail: null }
}

function isBackwards(
  startChapter: number,
  startVerse: number,
  endChapter: number,
  endVerse: number,
): boolean {
  if (endChapter !== startChapter) return endChapter < startChapter
  return endVerse < startVerse
}
