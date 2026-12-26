import { expect } from '@playwright/test'

import { answerOf } from '../answer-of'
import { readRow } from '../read-row'
import type { HeavyChurch, HeavyJobCase } from '../types'

const SLOW = { timeout: 300_000 }
const [BOOKS, CHAPTERS, VERSES] = [20, 10, 30]

function bibleXml(name: string): string {
  const times = (count: number, each: (number: number) => string) =>
    Array.from({ length: count }, (_, i) => each(i + 1)).join('')
  const books = times(
    BOOKS,
    (book) =>
      `<book number="${book}">${times(
        CHAPTERS,
        (chapter) =>
          `<chapter number="${chapter}">${times(
            VERSES,
            (verse) =>
              `<verse number="${verse}">Test verse ${book} ${chapter} ${verse} of ${name}.</verse>`,
          )}</chapter>`,
      )}</book>`,
  )
  return `<?xml version="1.0" encoding="utf-8"?><bible translation="${name}"><testament name="Old">${books}</testament></bible>`
}

/** Bibles, each named after its round. */
export function bibleJobs({ server, api }: HeavyChurch): HeavyJobCase[] {
  const ids = new Map<string, number>()
  const found = (round: string) =>
    readRow<{ bibles: number; verses: number; indexed: number }>(
      server.databasePath,
      `WITH mine AS (SELECT id FROM bible_translations WHERE name = ?),
            verse AS (SELECT id FROM bible_verses
                       WHERE translation_id IN (SELECT id FROM mine))
       SELECT (SELECT count(*) FROM mine) AS bibles,
              (SELECT count(*) FROM verse) AS verses,
              (SELECT count(*) FROM bible_verses_fts
                WHERE rowid IN (SELECT id FROM verse)) AS indexed`,
      round,
    )
  const addBible = async (round: string) => {
    const { id } = await answerOf<{ id: number }>(
      await api.post('/api/bible/translations', {
        data: {
          name: round,
          abbreviation: round,
          language: 'en',
          xmlContent: bibleXml(round),
        },
        ...SLOW,
      }),
    )
    ids.set(round, id)
  }
  const verses = BOOKS * CHAPTERS * VERSES

  return [
    {
      job: 'bible-import',
      run: addBible,
      check: (round) =>
        expect(found(round)).toEqual({ bibles: 1, verses, indexed: verses }),
    },
    {
      job: 'bible-delete',
      prepare: addBible,
      run: async (round) => {
        await answerOf(
          await api.delete(`/api/bible/translations/${ids.get(round)}`, SLOW),
        )
      },
      check: (round) => {
        expect(found(round)).toEqual({ bibles: 0, verses: 0, indexed: 0 })
        const { left } = readRow<{ left: number }>(
          server.databasePath,
          'SELECT count(*) AS left FROM bible_verses WHERE translation_id = ?',
          ids.get(round) as number,
        )
        expect(left, 'verses of a Bible that is gone').toBe(0)
      },
    },
  ]
}
