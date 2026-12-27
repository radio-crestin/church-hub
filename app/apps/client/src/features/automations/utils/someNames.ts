import { joinNames } from './joinNames'
import type { SentenceContext } from './sentenceContext'

/** How many names a line holds before "3 more". */
const MOST = 4

/** Names in a row, the first few and how many more. */
export function someNames(
  names: string[],
  { language, t }: SentenceContext,
): string {
  // One more is named: "1 more" is no shorter.
  if (names.length <= MOST + 1) return joinNames(names, language)
  return joinNames(
    [
      ...names.slice(0, MOST),
      t('automations:say.moreNames', { count: names.length - MOST }),
    ],
    language,
  )
}
