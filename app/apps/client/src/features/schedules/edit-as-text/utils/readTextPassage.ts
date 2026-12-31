import type { BibleBook, BibleTranslation } from '../../../bible/types'
import { parsePassageRange } from '../../../bible/utils/parsePassageRange'
import type { VerseteTineriEntryInput } from '../../types'
import type { ParsedScheduleItem } from '../../utils/parseScheduleText'
import { passageRangeToReadingFields } from '../../utils/passageRangeToReadingFields'
import { splitReadingList } from '../../utils/splitReadingList'
import type { ItemToSave, TextProblem } from '../types'

/** The Bible the passages are read from: the one the Bible page shows. */
export interface TextBible {
  translation: Pick<BibleTranslation, 'id' | 'abbreviation'>
  books: BibleBook[]
}

/**
 * "Ana - Ioan 3:16", or a reference alone ("Ioan 3:16-18" has a dash of its
 * own, so it is tried first); null for neither.
 */
function readReading(
  text: string,
  { translation, books }: TextBible,
): VerseteTineriEntryInput | null {
  const alone = parsePassageRange({ input: text, books })
  const [, personName = '', reference = ''] =
    alone.status === 'valid' ? [] : (text.match(/^(.+?)\s*[-–—]\s*(.+)$/) ?? [])
  const parsed =
    alone.status === 'valid'
      ? alone
      : parsePassageRange({ input: reference.trim(), books })
  if (parsed.status !== 'valid') return null
  return {
    personName: personName.trim(),
    translationId: translation.id,
    ...passageRangeToReadingFields(parsed),
  }
}

/** A [V] or [VT] line as it is saved, or what is wrong with it. */
export function readTextPassage(
  { type, content, lineNumber }: ParsedScheduleItem,
  bible: TextBible | null,
): { input: ItemToSave } | { problem: TextProblem } {
  const problem = (error: TextProblem['error'], what = content) => ({
    problem: { lineNumber, content: what, error },
  })
  if (!bible) return problem('noBibleTranslation')

  if (type === 'bible_passage') {
    const { translation, books } = bible
    const parsed = parsePassageRange({ input: content, books })
    if (parsed.status !== 'valid') return problem('invalidBibleReference')
    return {
      input: {
        type: 'slide',
        biblePassage: {
          translationId: translation.id,
          translationAbbreviation: translation.abbreviation,
          ...passageRangeToReadingFields(parsed),
        },
      },
    }
  }

  const texts = splitReadingList(content)
  const readings = texts.map((text) => readReading(text, bible))
  const valid = readings.filter((reading) => reading !== null)
  if (valid.length < readings.length) return problem('invalidVtFormat')
  return {
    input: {
      type: 'slide',
      slideType: 'versete_tineri',
      verseteTineriEntries: valid,
    },
  }
}
