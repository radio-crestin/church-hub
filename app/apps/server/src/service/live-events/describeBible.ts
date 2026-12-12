import type { LiveBible } from './types'
import { toPlainText } from '../../utils/toPlainText'
import type {
  TemporaryBibleContent,
  TemporaryBiblePassageContent,
  VerseteTineriEntry,
} from '../presentation/types'

export function describeVerse(verse: TemporaryBibleContent): LiveBible {
  const number = verse.currentVerseIndex + 1
  return {
    reference: `${verse.bookName} ${verse.chapter}:${number}`,
    translation: verse.translationAbbreviation,
    book: verse.bookName,
    bookCode: verse.bookCode,
    chapter: verse.chapter,
    verses: [{ number, text: toPlainText(verse.text) }],
    secondary: verse.secondaryText
      ? {
          translation: verse.secondaryTranslationAbbreviation ?? '',
          text: toPlainText(verse.secondaryText),
        }
      : null,
    reader: null,
  }
}

/** The passage's range: "Psalmii 23:1-6", "Ioan 3:36-4:2". */
function passageReference(passage: TemporaryBiblePassageContent): string {
  const { bookName, startChapter, startVerse, endChapter, endVerse } = passage
  const start = `${bookName} ${startChapter}:${startVerse}`
  if (endChapter !== startChapter) return `${start}-${endChapter}:${endVerse}`
  return endVerse === startVerse ? start : `${start}-${endVerse}`
}

export function describePassage(
  passage: TemporaryBiblePassageContent,
): LiveBible {
  const verse = passage.verses[passage.currentVerseIndex]
  const secondary = passage.secondaryVerses?.[passage.currentVerseIndex]
  return {
    reference: passageReference(passage),
    translation: passage.translationAbbreviation,
    book: passage.bookName,
    bookCode: passage.bookCode,
    chapter: passage.startChapter,
    verses: verse
      ? [{ number: verse.verse, text: toPlainText(verse.text) }]
      : [],
    secondary: secondary
      ? {
          translation: passage.secondaryTranslationAbbreviation ?? '',
          text: toPlainText(secondary.text),
        }
      : null,
    reader: null,
  }
}

/** A Versete tineri entry: one person's verses, read as one text. */
export function describeVerseteEntry(entry: VerseteTineriEntry): LiveBible {
  return {
    reference: toPlainText(entry.reference),
    translation: '',
    book: entry.bookName,
    bookCode: entry.bookCode,
    chapter: entry.startChapter,
    verses: [],
    secondary: null,
    reader: entry.personName || null,
  }
}
