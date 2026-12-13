import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * The song search's typo vocabulary stays in memory and follows the index
 * as songs come in, change and go (a sync slice or an import writes them
 * as a batch), instead of being read whole again after each batch: a song
 * imported or re-imported a moment ago is found with a typo straight away.
 */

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

async function foundIds(request: APIRequestContext, query: string) {
  const response = await request.get(
    `/api/songs/search?q=${encodeURIComponent(query)}`,
  )
  expect(response.status()).toBe(200)
  return ((await response.json()).data as Array<{ id: number }>).map(
    (song) => song.id,
  )
}

async function importSong(
  request: APIRequestContext,
  title: string,
  line: string,
) {
  const response = await request.post('/api/songs/batch', {
    data: {
      songs: [{ title, slides: [{ content: `<p>${line}</p>`, sortOrder: 0 }] }],
      overwriteDuplicates: true,
    },
  })
  expect(response.status()).toBe(201)
  const [songId] = (await response.json()).data.songIds as number[]
  expect(songId).toBeDefined()
  return songId as number
}

test('a song imported, re-imported and deleted is found with a typo while it is there', async ({
  request,
}) => {
  // A search first, so the vocabulary is in memory before the songs change.
  await foundIds(request, 'cetatea')
  const first = newWord('zorilan')
  const second = newWord('hermavil')
  const title = `E2E Vocabulary ${Date.now()}`
  const songId = await importSong(
    request,
    title,
    `Departe peste ape strălucește ${first}`,
  )
  try {
    expect(await foundIds(request, misspelled(first))).toContain(songId)

    expect(
      await importSong(request, title, `Departe peste munți răsare ${second}`),
    ).toBe(songId)
    expect(await foundIds(request, misspelled(second))).toContain(songId)
    expect(await foundIds(request, first)).not.toContain(songId)
  } finally {
    await request.delete(`/api/songs/${songId}`)
  }
  expect(await foundIds(request, misspelled(second))).not.toContain(songId)
})
