import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * A verse shown with a second translation under it, stepped on by the
 * server (MIDI, a remote, the Control room): the second translation follows
 * to the new verse, within the chapter and across into the next one, instead
 * of keeping the previous verse's text.
 */

// The server holds one presentation state: no sibling test may present.
test.describe.configure({ mode: 'serial' })

interface Verse {
  id: number
  bookName: string
  verse: number
  text: string
}

interface Translation {
  id: number
  abbreviation: string
  bookId: number
  /** The chapter's verses by number. */
  chapter: (chapter: number) => Promise<Map<number, Verse>>
}

async function data<T>(request: APIRequestContext, url: string): Promise<T> {
  const response = await request.get(url)
  expect(response.ok(), url).toBe(true)
  return (await response.json()).data
}

/** The bundled translation in `language`, with its book of John. */
async function translationWithJohn(
  request: APIRequestContext,
  language: string,
): Promise<Translation> {
  const all = await data<
    { id: number; abbreviation: string; language: string }[]
  >(request, '/api/bible/translations')
  const translation = all.find((t) => t.language === language)
  if (!translation) throw new Error(`no ${language} translation`)
  const books = await data<{ id: number; bookCode: string }[]>(
    request,
    `/api/bible/books/${translation.id}`,
  )
  const john = books.find((book) => book.bookCode === 'JHN')
  if (!john) throw new Error(`no John in ${translation.abbreviation}`)
  return {
    ...translation,
    bookId: john.id,
    chapter: async (chapter) =>
      new Map(
        (
          await data<Verse[]>(
            request,
            `/api/bible/verses/${john.id}/${chapter}`,
          )
        ).map((verse) => [verse.verse, verse]),
      ),
  }
}

async function present(
  request: APIRequestContext,
  primary: Translation,
  secondary: Translation,
  chapter: number,
  verseNumber: number,
) {
  const verses = await primary.chapter(chapter)
  const verse = verses.get(verseNumber)!
  const secondaryVerse = (await secondary.chapter(chapter)).get(verseNumber)!
  const response = await request.post('/api/presentation/temporary-bible', {
    data: {
      verseId: verse.id,
      reference: `${verse.bookName} ${chapter}:${verseNumber} - ${primary.abbreviation}`,
      text: verse.text,
      translationAbbreviation: primary.abbreviation,
      bookName: verse.bookName,
      translationId: primary.id,
      bookId: primary.bookId,
      bookCode: 'JHN',
      chapter,
      currentVerseIndex: [...verses.keys()].indexOf(verseNumber),
      secondaryText: secondaryVerse.text,
      secondaryBookName: secondaryVerse.bookName,
      secondaryTranslationAbbreviation: secondary.abbreviation,
    },
  })
  expect(response.ok()).toBe(true)
}

// The server ignores a step not newer than the last one.
let lastStepAt = 0

/** Steps once; the verse on the screens and the second translation under it. */
async function step(request: APIRequestContext, direction: 'next' | 'prev') {
  lastStepAt = Math.max(Date.now(), lastStepAt + 1)
  const response = await request.post('/api/presentation/navigate-temporary', {
    data: { direction, requestTimestamp: lastStepAt },
  })
  expect(response.ok()).toBe(true)
  const shown = (await response.json()).data.temporaryContent.data
  return { text: shown.text, secondaryText: shown.secondaryText }
}

test.describe('A server step with a second translation', () => {
  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
  })

  test('the second translation follows a server step within and across chapters', async ({
    request,
  }) => {
    await test.step('the second translation shows the new verse within the chapter', async () => {
      const romanian = await translationWithJohn(request, 'ro')
      const english = await translationWithJohn(request, 'en')
      const [ro3, en3] = [await romanian.chapter(3), await english.chapter(3)]
      await present(request, romanian, english, 3, 16)

      expect(await step(request, 'next')).toEqual({
        text: ro3.get(17)!.text,
        secondaryText: en3.get(17)!.text,
      })
      expect(await step(request, 'prev')).toEqual({
        text: ro3.get(16)!.text,
        secondaryText: en3.get(16)!.text,
      })
    })
    await test.step('the second translation follows into the next and previous chapter', async () => {
      const romanian = await translationWithJohn(request, 'ro')
      const english = await translationWithJohn(request, 'en')
      const lastOfThree = Math.max(...(await romanian.chapter(3)).keys())
      await present(request, romanian, english, 3, lastOfThree)

      expect(await step(request, 'next')).toEqual({
        text: (await romanian.chapter(4)).get(1)!.text,
        secondaryText: (await english.chapter(4)).get(1)!.text,
      })
      expect(await step(request, 'prev')).toEqual({
        text: (await romanian.chapter(3)).get(lastOfThree)!.text,
        secondaryText: (await english.chapter(3)).get(lastOfThree)!.text,
      })
    })
  })
})
