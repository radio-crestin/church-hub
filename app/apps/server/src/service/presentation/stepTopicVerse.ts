import type { TemporaryBibleContent, TopicVerseSource } from './types'
import { getRawDatabase } from '../../db'
import { getBibleTopicPassages } from '../bible/topics/getBibleTopicPassages'
import { passageKey } from '../bible/topics/getPassageTemplates'
import type { BibleTopicPassage } from '../bible/topics/types'
import type { BibleVerse } from '../bible/types'

/**
 * Where Next / Previous lands from a verse presented from a topic: the
 * verse, 'end' past the topic's last verse, 'start' before its first, or
 * null when the verse on screen is not one of the topic's.
 */
export type TopicStep = TemporaryBibleContent | 'end' | 'start' | null

/**
 * A topic's verse steps through its passage, then on to the next passage's
 * first verse (back: the previous passage's last), never into the rest of
 * the chapter. The verse stepped to carries its passage, and so its template.
 */
export function stepTopicVerse(
  data: TemporaryBibleContent,
  topic: TopicVerseSource,
  direction: 'next' | 'prev',
): TopicStep {
  const passages =
    getBibleTopicPassages(topic.topicId, data.translationId)?.passages ?? []
  const steps = passages.flatMap((passage) =>
    passage.verses.map((verse) => ({ passage, verse })),
  )
  const shownPassage = passageKey(topic.passage)
  const index = steps.findIndex(
    (step) =>
      step.verse.id === data.verseId &&
      passageKey(step.passage) === shownPassage,
  )
  if (index < 0) return null
  const target = steps[index + (direction === 'next' ? 1 : -1)]
  if (!target) return direction === 'next' ? 'end' : 'start'
  return toTopicVerse(data, topic.topicId, target.passage, target.verse)
}

function toTopicVerse(
  data: TemporaryBibleContent,
  topicId: number,
  passage: BibleTopicPassage,
  verse: BibleVerse,
): TemporaryBibleContent {
  const secondary = data.secondaryTranslationAbbreviation
    ? secondaryVerse(data.secondaryTranslationAbbreviation, verse)
    : null
  return {
    ...data,
    verseId: verse.id,
    reference: `${verse.bookName} ${verse.chapter}:${verse.verse} - ${data.translationAbbreviation}`,
    text: verse.text,
    bookId: verse.bookId,
    bookCode: verse.bookCode,
    bookName: verse.bookName,
    chapter: verse.chapter,
    currentVerseIndex: indexInChapter(verse),
    secondaryText: secondary?.text,
    secondaryBookName: secondary?.bookName,
    secondaryTranslationAbbreviation: secondary
      ? data.secondaryTranslationAbbreviation
      : undefined,
    topic: {
      topicId,
      passage: {
        book: passage.book,
        chapter: passage.chapter,
        startVerse: passage.startVerse,
        endVerse: passage.endVerse,
      },
    },
  }
}

/** Its 0-based place among its chapter's verses, as the Bible page lists them. */
function indexInChapter(verse: BibleVerse): number {
  const row = getRawDatabase()
    .query<{ count: number }, [number, number, number, number]>(
      `SELECT COUNT(*) AS count FROM bible_verses
       WHERE translation_id = ? AND book_id = ? AND chapter = ? AND verse < ?`,
    )
    .get(verse.translationId, verse.bookId, verse.chapter, verse.verse)
  return row?.count ?? verse.verse - 1
}

/** The same verse in the second translation shown under it, if it has it. */
function secondaryVerse(abbreviation: string, verse: BibleVerse) {
  return getRawDatabase()
    .query<
      { text: string; bookName: string },
      [string, string, number, number]
    >(
      `SELECT v.text AS text, b.book_name AS bookName
       FROM bible_verses v
       JOIN bible_books b ON b.id = v.book_id
       JOIN bible_translations t ON t.id = v.translation_id
       WHERE t.abbreviation = ? AND b.book_code = ? AND v.chapter = ? AND v.verse = ?`,
    )
    .get(abbreviation, verse.bookCode, verse.chapter, verse.verse)
}
