import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * Song Marcaje (bookmarks): each row shows the song's key, kept in step when
 * the key button changes it; a song is marked sung and the list filtered by
 * it. The list is edited as text in the same Markdown the export writes,
 * which names every song by its id, so it reads back to the same list.
 *
 * Every step rewrites the one global song bookmark list.
 */

const created: number[] = []

async function createSong(
  request: APIRequestContext,
  title: string,
  keyLine?: string,
) {
  const response = await request.post('/api/songs', {
    data: {
      title,
      keyLine,
      slides: [{ content: `<p>${title} lyrics</p>`, sortOrder: 0 }],
    },
  })
  expect(response.status()).toBe(201)
  const song = (await response.json()).data as { id: number; title: string }
  created.push(song.id)
  return song
}

async function bookmarks(request: APIRequestContext) {
  return (await (await request.get('/api/song-bookmarks')).json())
    .data as Array<{
    id: number
    songId: number
    sortOrder: number
    isSung: boolean
  }>
}

async function listOrder(request: APIRequestContext) {
  const notes = (await (await request.get('/api/song-bookmark-notes')).json())
    .data as Array<{ content: string; sortOrder: number }>
  return [
    ...(await bookmarks(request)).map((b) => ({
      sortOrder: b.sortOrder,
      item: b.songId as number | string,
    })),
    ...notes.map((n) => ({ sortOrder: n.sortOrder, item: n.content })),
  ]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((entry) => entry.item)
}

const writeText = async (request: APIRequestContext, text: string) =>
  (
    await (
      await request.put('/api/song-bookmarks/text', { data: { text } })
    ).json()
  ).data

test.afterAll(async ({ request }) => {
  await request.delete('/api/song-bookmarks')
  for (const id of created) await request.delete(`/api/songs/${id}`)
})

test('Marcaje show the key, mark songs sung, and are edited as Markdown text', async ({
  page,
  request,
}) => {
  await request.delete('/api/song-bookmarks')
  const uniq = Date.now()
  const oldKey = `Zkey-${uniq}-A`
  const newKey = `Zkey-${uniq}-B`
  const first = await createSong(request, `E2E Text First ${uniq}`, oldKey)
  const second = await createSong(request, `E2E Text Second ${uniq}`)
  const typed = await createSong(request, `E2E Ţext Typed ${uniq}`)
  await request.post('/api/song-bookmarks', { data: { songId: first.id } })
  await request.post('/api/song-bookmarks', { data: { songId: second.id } })

  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto(`/songs/${first.id}`)
  const rows = page.getByTestId('bookmark-item')
  await expect(rows).toHaveCount(2, { timeout: 15000 })

  await test.step('the key button changes the key the Marcaje row shows', async () => {
    const row = rows.filter({ hasText: first.title })
    await expect(row.getByTestId('bookmark-key-line')).toHaveText(oldKey)
    await page.getByTestId('song-key-button').click()
    const input = page.locator('dialog[open]').getByTestId('key-line-input')
    await input.fill(newKey)
    await page.locator('dialog[open]').getByTestId('key-line-save').click()
    await expect(row.getByTestId('bookmark-key-line')).toHaveText(newKey)
  })

  await test.step('the editor shows the list as Markdown and saves what is typed', async () => {
    await page.getByTestId('bookmarks-edit-text').click()
    const textarea = page.getByTestId('bookmarks-text-textarea')
    await expect(textarea).toHaveValue(
      `## ${first.title} {#song-${first.id}}\n## ${second.title} {#song-${second.id}}\n`,
    )
    // A song by its title typed without the diacritic, after a blank line,
    // then a note.
    await textarea.fill(
      `## ${second.title} {#song-${second.id}}\n\ne2e text typed ${uniq}\n> Final\n`,
    )
    await page.getByTestId('bookmarks-text-save').click()
    await expect(page.getByTestId('bookmarks-text-modal')).toBeHidden()
    await expect(rows).toHaveCount(2)
    expect(await listOrder(request)).toEqual([second.id, typed.id, 'Final'])
  })

  await test.step('an unknown song saves nothing and is pointed out by line', async () => {
    await page.getByTestId('bookmarks-edit-text').click()
    const textarea = page.getByTestId('bookmarks-text-textarea')
    // Filled once the list has loaded into it.
    await expect(textarea).not.toHaveValue('')
    await textarea.fill('> Intro\nNo Such Song Anywhere 123')
    await page.getByTestId('bookmarks-text-save').click()
    const errors = page.getByTestId('bookmarks-text-errors')
    await expect(errors).toContainText('2')
    await expect(errors).toContainText('No Such Song Anywhere 123')
    expect(await listOrder(request)).toEqual([second.id, typed.id, 'Final'])
    await page.reload()
  })

  await test.step('a song marked sung filters the list, and keeps its mark when the text is rewritten', async () => {
    const sung = rows.filter({ hasText: second.title })
    const pending = rows.filter({ hasText: typed.title })
    await sung.getByTestId('bookmark-sung-toggle').click()
    await expect
      .poll(
        async () =>
          (await bookmarks(request)).find((b) => b.songId === second.id)
            ?.isSung,
      )
      .toBe(true)
    await page.getByTestId('bookmark-filter-sung').click()
    await expect(sung).toBeVisible()
    await expect(pending).toHaveCount(0)
    await page.getByTestId('bookmark-filter-pending').click()
    await expect(pending).toBeVisible()
    await expect(sung).toHaveCount(0)
    await page.getByTestId('bookmark-filter-all').click()
    await expect(rows).toHaveCount(2)

    expect(
      await writeText(
        request,
        `## T {#song-${typed.id}}\n## S {#song-${second.id}}`,
      ),
    ).toMatchObject({ applied: true, songs: 2, errors: [] })
    expect(
      (await bookmarks(request)).map((row) => [row.songId, row.isSung]),
    ).toEqual([
      [typed.id, false],
      [second.id, true],
    ])
  })

  await test.step('the export names each song by id, keeps notes, lyrics as text, and reads back', async () => {
    await request.post('/api/song-bookmark-notes', { data: { content: 'Mid' } })
    const before = await listOrder(request)
    const exported = (
      await (await request.get('/api/song-bookmarks/export')).json()
    ).data as string
    const heading = exported.split('\n')[0]
    expect(heading.startsWith('## ')).toBe(true)
    expect(heading.endsWith(`{#song-${typed.id}}`)).toBe(true)
    expect(exported).toContain('\n> Mid\n')
    expect(exported).toContain(`${second.title} lyrics`)
    expect(exported).not.toContain('<p>')

    await request.delete('/api/song-bookmarks')
    expect((await writeText(request, exported)).errors).toEqual([])
    expect(await listOrder(request)).toEqual(before)
  })
})
