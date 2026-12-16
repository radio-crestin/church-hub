import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * Song and Bible search find a text however it is typed: without
 * diacritics, with the cedillas of an old keyboard or the ã of an old
 * encoding, with typos, by any name a song goes by; the closest match first,
 * a title above lyrics, an exact phrase above a category's priority (T-128:
 * one shared search engine for songs and the Bible).
 */

interface SongResult {
  id: number
  title: string
  highlightedTitle: string
  matchedContent: string
}

const CEDILLA = /[şţŞŢ]/
const TILDE_A = /[ãÃ]/
/** Letters only Romanian writes, of the languages whose ã is right. */
const ROMANIAN = /[ăĂîÎșțȘȚ]/

const fixture = (name: string) =>
  fileURLToPath(
    new URL(`../../server/src/db/fixtures/${name}`, import.meta.url),
  )

async function createSong(
  request: APIRequestContext,
  song: {
    title: string
    lines: string[]
    alternateTitles?: string[]
    sourceFilename?: string
    categoryId?: number
  },
) {
  const response = await request.post('/api/songs', {
    data: {
      title: song.title,
      alternateTitles: song.alternateTitles,
      sourceFilename: song.sourceFilename ?? null,
      categoryId: song.categoryId ?? null,
      slides: song.lines.map((content, sortOrder) => ({ content, sortOrder })),
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data as { id: number }
}

async function searchSongs(request: APIRequestContext, query: string) {
  const response = await request.get(
    `/api/songs/search?q=${encodeURIComponent(query)}`,
  )
  expect(response.status()).toBe(200)
  return (await response.json()).data as SongResult[]
}

async function foundIds(request: APIRequestContext, query: string) {
  return (await searchSongs(request, query)).map((song) => song.id)
}

async function deleteSongs(request: APIRequestContext, ids: number[]) {
  for (const id of ids) await request.delete(`/api/songs/${id}`)
}

/** A word no song holds: letters only, new on every run. */
function newWord(prefix: string) {
  const letters = Date.now()
    .toString(26)
    .split('')
    .map((digit) => String.fromCharCode(97 + Number.parseInt(digit, 26)))
    .join('')
  return `${prefix}${letters}`
}

/** The word with its fourth letter wrong. */
const misspelled = (word: string) => `${word.slice(0, 3)}x${word.slice(4)}`

test('song search ignores diacritics, cedillas and the old ã, title first', async ({
  request,
}) => {
  await test.step('the bundled songs write comma-below letters, never ã', () => {
    const text = readFileSync(fixture('default-songs.json'), 'utf8')
    expect(CEDILLA.test(text)).toBe(false)
    const songs = JSON.parse(text) as {
      title: string
      slides: { content: string }[]
    }[]
    const withTildeA = songs
      .map((song) => [song.title, ...song.slides.map((s) => s.content)])
      .map((parts) => parts.join(' '))
      .filter((line) => TILDE_A.test(line) && ROMANIAN.test(line))
    expect(withTildeA).toEqual([])
  })

  await test.step('bundled titles are found however their letters are typed', async () => {
    for (const [title, queries] of [
      [
        'Când mă strigă sfântul Miel',
        ['Cand ma striga sfantul Miel', 'Când mă strigă sfântul Miel'],
      ],
      [
        'Mare e Domnul și de laudă e demn',
        [
          'Mare e Domnul și de laudă e demn',
          'Mare e Domnul şi de laudă e demn',
          'mare e domnul si de lauda e demn',
        ],
      ],
      [
        'Al Său Cuvânt plin de slavă',
        ['Al Sãu Cuvânt plin de slavã', 'al sau cuvant plin de slava'],
      ],
    ] as const) {
      for (const query of queries) {
        expect((await searchSongs(request, query))[0]?.title, query).toBe(title)
      }
    }
  })

  const uniq = Date.now()
  const created: number[] = []
  const song = async (title: string, line: string, categoryId?: number) => {
    const { id } = await createSong(request, {
      title,
      lines: [line],
      categoryId,
    })
    created.push(id)
    return id
  }
  const category = (
    await (
      await request.post('/api/categories', {
        data: { name: `E2E Priority ${uniq}`, priority: 20 },
      })
    ).json()
  ).data as { id: number }

  try {
    await test.step('a title match ranks above a lyrics-only match', async () => {
      const lyricsMatch = await song(
        `E2E Rank Lyrics ${uniq}`,
        `Cântă inima mea ${uniq} ${uniq} ${uniq}`,
      )
      const titleMatch = await song(
        `Cântă inima mea ${uniq}`,
        'Alt text cu totul',
      )
      for (const query of [
        `Canta inima mea ${uniq}`,
        `Cântă inima mea ${uniq}`,
      ]) {
        const ids = await foundIds(request, query)
        expect(ids).toContain(lyricsMatch)
        expect(ids.indexOf(titleMatch), query).toBeLessThan(
          ids.indexOf(lyricsMatch),
        )
      }
    })

    await test.step('one word, every spelling: hyphen, apostrophe, joined, with î', async () => {
      // "ne-ncetat", "ne'ncetat", "nencetat" and "neîncetat" are one word in
      // Romanian songbooks (a made-up word of the same shape here).
      const hyphen = await song(
        `Doamne ne-ncezat Te lăudăm ${uniq}`,
        'Doamne, ne-ncezat Te lăudăm',
      )
      const apostrophe = await song(
        `Mulțimea Te-nconjoară ${uniq}`,
        "Mulțimea Te-nconjoară, Isuse, ne'ncezat privirea",
      )
      const joined = await song(
        `Spune-ți nencezat la toți ${uniq}`,
        'Spune-ți nencezat la toți să știe',
      )
      const withI = await song(
        `Te lăudăm neîncezat ${uniq}`,
        'Te lăudăm neîncezat căci meriți',
      )
      for (const query of ['ne-ncezat', "ne'ncezat", 'nencezat', 'neîncezat']) {
        const ids = await foundIds(request, query)
        for (const id of [hyphen, apostrophe, joined, withI]) {
          expect(ids, query).toContain(id)
        }
        for (const id of [hyphen, joined, withI]) {
          expect(ids.indexOf(id), query).toBeLessThan(ids.indexOf(apostrophe))
        }
      }
      const byId = new Map(
        (await searchSongs(request, 'ne-ncezat')).map((r) => [r.id, r]),
      )
      expect(byId.get(hyphen)?.highlightedTitle).toContain(
        '<mark>ne-ncezat</mark>',
      )
      expect(byId.get(withI)?.highlightedTitle).toContain(
        '<mark>neîncezat</mark>',
      )
      expect(byId.get(apostrophe)?.matchedContent).toMatch(
        /<mark>ne(?:'|&#0?39;|’)ncezat<\/mark>/,
      )
    })

    await test.step('the exact phrase beats a partial match in a higher-priority category', async () => {
      const marker = `qzprio${uniq}`
      const partial = await song(
        `Alt cântec ${marker}`,
        `Lumina vine iar ${marker} peste ape`,
        category.id,
      )
      const exact = await song(
        `Un cântec ${marker}`,
        `Peste cerul senin răsare lumina ${marker}`,
      )
      const ids = await foundIds(request, `cerul senin răsare lumina ${marker}`)
      expect(ids).toContain(exact)
      const partialAt = ids.indexOf(partial)
      expect(partialAt === -1 || ids.indexOf(exact) < partialAt).toBe(true)
    })

    await test.step('special characters never break the search', async () => {
      const response = await request.get(
        `/api/songs/search?q=${encodeURIComponent('test\'"<>&')}`,
      )
      expect([200, 400]).toContain(response.status())
    })
  } finally {
    await deleteSongs(request, created)
    await request.delete(`/api/categories/${category.id}`)
  }
})

test('song search tolerates typos and follows songs imported, re-imported and deleted', async ({
  request,
}) => {
  const importSong = async (title: string, line: string) => {
    const response = await request.post('/api/songs/batch', {
      data: {
        songs: [
          { title, slides: [{ content: `<p>${line}</p>`, sortOrder: 0 }] },
        ],
        overwriteDuplicates: true,
      },
    })
    expect(response.status()).toBe(201)
    return (await response.json()).data.songIds[0] as number
  }

  // A search first, so the typo vocabulary is in memory before songs change.
  await foundIds(request, 'cetatea')
  const title = `Cetatea zorilor ${Date.now()}`
  const songId = await importSong(
    title,
    'Departe peste munţii Hermonului strălucește cetatea Zorilandei',
  )
  const second = newWord('hermavil')
  try {
    for (const query of [
      'muntii Hermonlui straluceste cetatea Zorilandie',
      'peste munţii Hermon',
    ]) {
      expect((await searchSongs(request, query))[0]?.title, query).toBe(title)
    }

    expect(
      await importSong(title, `Departe peste munți răsare ${second}`),
    ).toBe(songId)
    expect(await foundIds(request, misspelled(second))).toContain(songId)
    expect(await foundIds(request, 'Zorilandei')).not.toContain(songId)
  } finally {
    await request.delete(`/api/songs/${songId}`)
  }
  expect(await foundIds(request, misspelled(second))).not.toContain(songId)
})

test('a song is found by every name it goes by, and gets its source title back', async ({
  request,
}) => {
  // A library imported with "use the first verse as the title" files a song
  // under its opening line; the name the source gave it is kept beside it.
  const marker = `qzx${Date.now()}`
  const real = await createSong(request, {
    title: `E o nouă zi, soarele răsare ${marker}`,
    alternateTitles: [`Zece mii de motive ${marker}`],
    lines: [
      `E o nouă zi, soarele răsare ${marker}\nE vremea să cânt din nou`,
      `Cântă suflet al meu pentru Dumnezeu ${marker}\nCântă ca la început`,
    ],
  })
  // Quotes the real name in its lyrics: found, but never ahead of it.
  const decoy = await createSong(request, {
    title: `Alt cântec ${marker}`,
    lines: [`Am zece mii de motive ${marker} să mă bucur`],
  })
  // Same shape, no alternate title, as every song imported before the fix.
  const filename = `${marker}.xml`
  const imported = await createSong(request, {
    title: `Un prim vers oarecare ${marker}`,
    lines: [`Un prim vers oarecare ${marker}`],
    sourceFilename: filename,
  })

  try {
    await test.step('by its real title, ahead of a song that quotes it', async () => {
      const ids = await foundIds(request, `Zece mii de motive ${marker}`)
      expect(ids.indexOf(real.id)).toBeGreaterThanOrEqual(0)
      expect(ids.indexOf(real.id)).toBeLessThan(ids.indexOf(decoy.id))
      expect(ids).not.toContain(imported.id)
    })

    await test.step('by part of it, its first verse, the chorus, a fragment', async () => {
      for (const query of [
        `zece mii ${marker}`,
        `E o nouă zi ${marker}`,
        `e o noua zi soarele rasare ${marker}`,
        `Cântă suflet al meu ${marker}`,
        `pentru Dumnezeu ${marker}`,
      ]) {
        expect(await foundIds(request, query), query).toContain(real.id)
      }
    })

    await test.step('a library already imported gets the source titles back', async () => {
      const recover = () =>
        request.post('/api/songs/alternate-titles', {
          data: {
            entries: [
              {
                sourceFilename: filename,
                titles: [`Numele adevărat ${marker}`],
              },
            ],
          },
        })
      expect((await (await recover()).json()).data).toEqual({
        matched: 1,
        updated: 1,
      })
      await expect
        .poll(() => foundIds(request, `Numele adevărat ${marker}`))
        .toContain(imported.id)
      expect(
        await foundIds(request, `Un prim vers oarecare ${marker}`),
      ).toContain(imported.id)
      // Again changes nothing: the song already carries the name.
      expect((await (await recover()).json()).data).toEqual({
        matched: 1,
        updated: 0,
      })
    })

    await test.step('a batch larger than one commit is refused', async () => {
      const response = await request.post('/api/songs/alternate-titles', {
        data: {
          entries: Array.from({ length: 501 }, (_, index) => ({
            sourceFilename: `f${index}.xml`,
            titles: ['x'],
          })),
        },
      })
      expect(response.status()).toBe(400)
      expect((await response.json()).error).toContain('Too many')
    })
  } finally {
    await deleteSongs(request, [real.id, decoy.id, imported.id])
  }
})

test('Bible search finds a verse typed with typos, cedillas or no diacritics', async ({
  request,
}) => {
  const bible = readFileSync(fixture('default-bibles.json'), 'utf8')
  expect(CEDILLA.test(bible)).toBe(false)

  const translations = (await (
    await request.get('/api/bible/translations')
  ).json()) as { data: { id: number; language: string }[] }
  const romanian = translations.data.find((t) => t.language === 'ro')
  expect(romanian).toBeDefined()

  const books = (await (
    await request.get(`/api/bible/books/${romanian?.id}`)
  ).json()) as { data: { bookName: string }[] }
  const names = books.data.map((book) => book.bookName)
  expect(names).toEqual(
    expect.arrayContaining(['1 Împărați', '2 Împărați', 'Țefania']),
  )
  expect(names.filter((name) => CEDILLA.test(name))).toEqual([])

  const firstResult = async (query: string) => {
    const response = await request.get(
      `/api/bible/search?q=${encodeURIComponent(query)}&translationId=${romanian?.id}&limit=50`,
    )
    expect(response.status()).toBe(200)
    const { data } = await response.json()
    return data.results[0] as { reference: string; text: string }
  }

  for (const query of [
    'singurul Lui Fiu pentru ca oricine',
    'atat de mult a iubti Dumnezue lumea',
    'fiindca atat de mult a iubit',
    'Fiindcă atît de mult a iubit',
  ]) {
    expect((await firstResult(query)).reference, query).toMatch(/Ioan 3:16/)
  }
  for (const query of [
    'cerurile și pământul',
    'cerurile şi pământul',
    'cerurile si pamantul',
  ]) {
    const first = await firstResult(query)
    expect(first.reference, query).toMatch(/Geneza 1:1/)
    expect(first.text).toContain(
      'La început, Dumnezeu a făcut cerurile și pământul.',
    )
  }
  const byReference = await request.get(
    `/api/bible/search?q=${encodeURIComponent('Gen 1:1')}`,
  )
  expect((await byReference.json()).data.type).toBe('reference')
})

test('a category is saved from values, never as SQL', async ({ request }) => {
  const save = (data: Record<string, unknown>) =>
    request.post('/api/categories', { data })
  const read = async (id: number) =>
    (
      (await (await request.get('/api/categories')).json()).data as Array<{
        id: number
        name: string
        priority: number
      }>
    ).find((c) => c.id === id)

  const created = await save({ name: `E2E Save ${Date.now()}`, priority: 1 })
  expect(created.status()).toBe(201)
  const category = (await created.json()).data as { id: number; name: string }

  try {
    for (const priority of ['abc', '2', 1.5, `1, name = 'changed'`, null]) {
      const response = await save({
        id: category.id,
        name: category.name,
        priority,
      })
      expect(response.status(), JSON.stringify(priority)).toBe(400)
      expect(await read(category.id)).toMatchObject({
        name: category.name,
        priority: 1,
      })
    }

    const badNew = await save({
      name: `E2E Save bad ${Date.now()}`,
      priority: 'high',
    })
    if (badNew.ok()) {
      await request.delete(`/api/categories/${(await badNew.json()).data.id}`)
    }
    expect(badNew.status()).toBe(400)

    const name = `E2E Save "Cântări" d'acum ${Date.now()}`
    const renamed = await save({ id: category.id, name, priority: 7 })
    expect(renamed.status()).toBe(200)
    expect(await read(category.id)).toMatchObject({ name, priority: 7 })
  } finally {
    expect(
      (await request.delete(`/api/categories/${category.id}`)).status(),
    ).toBe(200)
  }
})

test('the song list is paged, also when only uncategorized songs are asked for', async ({
  request,
}) => {
  const DEFAULT_PAGE_SIZE = 50
  const { data: firstPage } = await (await request.get('/api/songs')).json()
  expect(firstPage.songs.length).toBe(
    Math.min(firstPage.total, DEFAULT_PAGE_SIZE),
  )
  expect(firstPage.hasMore).toBe(firstPage.total > DEFAULT_PAGE_SIZE)

  const page = async (offset: number) =>
    (
      (
        await (
          await request.get(`/api/songs?limit=3&offset=${offset}&sortBy=title`)
        ).json()
      ).data.songs as Array<{ id: number }>
    ).map((song) => song.id)
  const first = await page(0)
  expect(first.length).toBeLessThanOrEqual(3)
  for (const id of await page(3)) expect(first).not.toContain(id)

  const { id: songId } = await createSong(request, {
    title: `E2E Uncategorized ${Date.now()}`,
    lines: ['no category'],
  })
  try {
    const { data } = await (
      await request.get(
        '/api/songs?uncategorizedOnly=true&limit=500&sortBy=newest',
      )
    ).json()
    const songs = data.songs as Array<{ id: number; categoryId: number }>
    expect(songs.every((song) => song.categoryId === null)).toBe(true)
    expect(songs.map((song) => song.id)).toContain(songId)
  } finally {
    await request.delete(`/api/songs/${songId}`)
  }
})
