import { useQueries } from '@tanstack/react-query'

import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { normalizeForSearch } from '~/utils/normalizeForSearch'
import { useBooks, useSelectedBibleTranslations } from '../../../bible'
import { parsePassageRange } from '../../../bible/utils/parsePassageRange'
import { searchSongs } from '../../../songs/service/songs'
import type { TextCodes } from '../../utils/generateScheduleText'
import type { Lookalike } from '../types'

/** The library's song with exactly this title, however its letters are written. */
async function songTitled(title: string) {
  const wanted = normalizeForSearch(title)
  const found = await searchSongs(title)
  return found.find((song) => normalizeForSearch(song.title) === wanted) ?? null
}

/**
 * Which of these texts, on lines without a code, read as a verse or as a song
 * of the library: nearly always a code left out, so the operator is asked.
 */
export function useTextLookalikes(
  written: string[],
  codes: TextCodes,
): ReadonlyMap<string, Lookalike> {
  const { primaryTranslation } = useSelectedBibleTranslations()
  const { data: books = [] } = useBooks(primaryTranslation?.id)
  // Not at every key: a title is looked up once it is written.
  const { debouncedValue } = useDebouncedValue(written.join('\n'), 400)
  const texts = [...new Set(debouncedValue.split('\n').filter(Boolean))]

  const isVerse = (text: string) =>
    parsePassageRange({ input: text, books }).status === 'valid'
  const songs = useQueries({
    queries: texts.map((title) => ({
      queryKey: ['songs', 'titled', title],
      queryFn: () => songTitled(title),
      staleTime: 60_000,
    })),
  })

  const lookalikes = new Map<string, Lookalike>()
  texts.forEach((text, index) => {
    const song = songs[index]?.data
    if (isVerse(text)) {
      lookalikes.set(text, { kind: 'verse', line: `${text} [V]` })
    } else if (song) {
      const line = `${song.title} #${song.id} [${codes.song}]`
      lookalikes.set(text, { kind: 'song', line })
    }
  })
  return lookalikes
}
