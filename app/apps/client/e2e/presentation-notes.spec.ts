import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Notes and blank screens as the operator uses them (CH-488): text that
 * "Edit as text" doesn't recognize is a blank screen and everything typed is
 * there when it is opened again, what can't be found is asked about before
 * anything changes, and in the list a note is added, read and removed, while
 * the screens never show one.
 */

const uniq = () => `${Date.now()} ${Math.random().toString(36).slice(2, 7)}`

interface Item {
  id: number
  itemType: string
  slideType: string | null
  slideContent: string | null
  note: string | null
  song: { title: string } | null
}

interface Fixture {
  program: number
  screen: number
  songs: { id: number; title: string }[]
}

let f: Fixture

async function post(request: APIRequestContext, path: string, data: unknown) {
  const response = await request.post(path, { data })
  expect(response.ok(), await response.text()).toBe(true)
  return (await response.json()).data
}

const itemsOf = async (request: APIRequestContext) =>
  (await (await request.get(`/api/schedules/${f.program}`)).json()).data
    .items as Item[]

test.beforeEach(async ({ page, request }) => {
  await setAppLanguage(page, 'en')
  const songs = []
  for (const name of ['First', 'Second', 'Library']) {
    const title = `E2E ${name} song ${uniq()}`
    const { id } = await post(request, '/api/songs', {
      title,
      slides: [{ content: `<p>${name} song words</p>`, sortOrder: 0 }],
    })
    songs.push({ id, title })
  }
  const { id: program } = await post(request, '/api/schedules', {
    title: `E2E notes ${uniq()}`,
  })
  const screen = await post(request, '/api/screens', {
    name: `E2E notes ${uniq()}`,
    type: 'primary',
  })
  f = { program, songs, screen: screen.id }
  for (const data of [
    { songId: songs[0].id },
    {
      slideType: 'announcement',
      slideContent: '<p><b>Welcome</b><br>everyone</p>',
    },
    { media: { itemType: 'video', itemConfig: { source: 'random' } } },
    { songId: songs[1].id },
  ]) {
    await post(request, `/api/schedules/${program}/items`, data)
  }
})

test.afterEach(async ({ request }) => {
  await request.post('/api/presentation/clear-temporary')
  await request.delete(`/api/schedules/${f.program}`)
  await request.delete(`/api/screens/${f.screen}`)
  for (const { id } of f.songs) await request.delete(`/api/songs/${id}`)
})

const rows = (page: Page) => page.getByTestId('schedule-item')

async function openAsText(page: Page) {
  await page.getByTestId('schedule-edit-as-text').click()
  const dialog = page.locator('dialog[open]')
  // The window opens before its text arrives.
  await expect(dialog.locator('textarea')).not.toHaveValue('')
  return {
    dialog,
    field: dialog.locator('textarea'),
    summary: dialog.getByTestId('edit-as-text-summary'),
    problems: dialog.getByTestId('edit-as-text-problems'),
    save: dialog.getByTestId('edit-as-text-save'),
  }
}

/** The lines of the entries, without the reference part under them. */
const written = (text: string) =>
  text.split('--- Schedule Content ---')[0].trim().split('\n')

test('any text can be saved as text: what isn’t recognized is a blank screen, and it opens again as typed', async ({
  page,
  request,
}) => {
  const before = await itemsOf(request)
  await page.goto(`/schedules/${f.program}`)
  await expect(rows(page)).toHaveCount(4)
  let text = await openAsText(page)
  const [first, welcome, video, second] = written(await text.field.inputValue())

  await test.step('opened and saved without a change, every entry stays as it is', async () => {
    await text.save.click()
    await expect(text.dialog).toHaveCount(0)
    const strip = (items: Item[]) =>
      items.map((item) => ({ ...item, updatedAt: null }))
    expect(strip(await itemsOf(request))).toEqual(strip(before))
    text = await openAsText(page)
  })

  const typed = [
    second,
    '// Piano starts alone',
    '//',
    '// The band at verse 2',
    'Prayer',
    '// The elder prays',
    video,
    'Bread & wine, in silence…',
    welcome,
    first,
  ]

  await test.step('it says which lines will be blank screens, and saves at once', async () => {
    await text.field.fill(typed.join('\n'))
    await expect(text.summary).toContainText('2 of them blank screens')
    await expect(text.summary).toContainText('Line 5: “Prayer”')
    await text.save.click()
    await expect(text.dialog).toHaveCount(0)
  })

  await test.step('the entries it had are the same ones, each blank screen in its place', async () => {
    const [song, announcement, media, other] = before
    expect(await itemsOf(request)).toMatchObject([
      { id: other.id, note: 'Piano starts alone\n\nThe band at verse 2' },
      { slideType: 'blank', note: 'Prayer\nThe elder prays' },
      { id: media.id, itemType: 'video' },
      { slideType: 'blank', note: 'Bread & wine, in silence…' },
      // Its bold words and its two lines are still there.
      { id: announcement.id, slideContent: announcement.slideContent },
      { id: song.id, note: null },
    ])
    await expect(rows(page).nth(1)).toContainText('Prayer')
    await expect(rows(page).nth(1)).toContainText('The elder prays')
  })

  await test.step('opened again it is as typed; the list to share has no notes', async () => {
    text = await openAsText(page)
    expect(written(await text.field.inputValue())).toEqual(typed)
    await text.dialog.getByRole('button', { name: 'Plain text' }).click()
    const plain = text.dialog.locator('pre')
    await expect(plain).toContainText(f.songs[0].title)
    for (const word of ['Prayer', 'elder', 'Piano', 'silence', '#', '[']) {
      await expect(plain).not.toContainText(word)
    }
  })
})

test('what others add while the text is open stays, and so does what is typed', async ({
  page,
  request,
}) => {
  await page.goto(`/schedules/${f.program}`)
  await expect(rows(page)).toHaveCount(4)
  const { dialog, field, save } = await openAsText(page)
  const text = await field.inputValue()

  const [first, , , last] = await itemsOf(request)
  await post(request, `/api/schedules/${f.program}/items`, {
    slideType: 'blank',
    note: 'Their prayer',
    afterItemId: first.id,
  })
  const noted = await request.put(
    `/api/schedules/${f.program}/items/${last.id}/note`,
    { data: { note: 'Their note' } },
  )
  expect(noted.ok()).toBe(true)

  await field.fill(`My prayer\n${text}`)
  await save.click()
  await expect(dialog).toHaveCount(0)
  await expect(rows(page)).toHaveCount(6)
  expect((await itemsOf(request)).map(({ note }) => note)).toEqual([
    'My prayer',
    null,
    'Their prayer',
    null,
    null,
    'Their note',
  ])
})

test('a line that looks like a code left out is pointed out, and one that can’t be found is asked about before anything changes', async ({
  page,
  request,
}) => {
  const before = await itemsOf(request)
  await page.goto(`/schedules/${f.program}`)
  await expect(rows(page)).toHaveCount(4)
  const { dialog, field, summary, problems, save } = await openAsText(page)
  const library = f.songs[2]

  await field.fill(
    ['Ioan 3:16', library.title, 'Ioan 3:99 [V]', 'Gone.mp4 [#999999]'].join(
      '\n',
    ),
  )
  const hints = summary.getByTestId('edit-as-text-lookalike')
  await expect(hints).toHaveCount(2)
  await expect(hints.nth(0)).toContainText('looks like a Bible verse')
  await expect(hints.nth(1)).toContainText('is a song in your library')
  await hints.nth(0).getByRole('button', { name: 'Make it a verse' }).click()
  await expect(field).toHaveValue(/^Ioan 3:16 \[V\]\n/)
  await hints.nth(0).getByRole('button', { name: 'Make it a song' }).click()
  await expect(field).toHaveValue(
    new RegExp(`\n${library.title} #${library.id} \\[S\\]\n`),
  )
  await expect(hints).toHaveCount(0)

  const makeBlank = problems.getByRole('button', {
    name: 'Make it a blank screen',
  })
  await save.click()
  await expect(problems).toContainText('Gone.mp4')
  expect(await itemsOf(request)).toEqual(before)
  await makeBlank.click()

  await save.click()
  await expect(problems).toContainText('Ioan 3:99')
  expect(await itemsOf(request)).toEqual(before)
  await makeBlank.click()
  // Chosen, so it isn't pointed out again.
  await expect(hints).toHaveCount(0)

  // A song nobody has: also kept as a blank screen.
  await field.fill(`${await field.inputValue()}\nNo such song ${uniq()} [S]`)
  await save.click()
  await dialog.getByRole('button', { name: 'Blank screen' }).click()
  await dialog.getByRole('button', { name: 'Continue' }).click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  expect(await itemsOf(request)).toMatchObject([
    { slideType: 'versete_tineri' },
    { song: { title: library.title } },
    { slideType: 'blank', note: 'Ioan 3:99' },
    { slideType: 'blank', note: 'Gone.mp4' },
    { slideType: 'blank', note: expect.stringMatching(/^No such song/) },
  ])
})

test('in the list: a note on an entry, a blank screen between two songs, and nothing of either on a screen', async ({
  page,
  request,
  context,
}) => {
  await page.goto(`/schedules/${f.program}`)
  await expect(rows(page)).toHaveCount(4)
  const dialog = page.getByTestId('item-note-dialog')
  const field = page.getByTestId('item-note-text')
  const note = rows(page).first().getByTestId('schedule-item-note')

  await test.step('a note is added from the entry’s menu and read under it', async () => {
    await rows(page).first().getByTestId('schedule-item-options').click()
    await page.getByRole('button', { name: 'Add note' }).click()
    await expect(dialog).toContainText(`Note: ${f.songs[0].title.slice(0, 20)}`)
    await field.fill('Piano starts alone')
    await page.getByTestId('item-note-save').click()
    await expect(note).toHaveText('Piano starts alone')
  })

  await test.step('a blank screen goes after the entry it was added from', async () => {
    await page
      .getByTestId('schedule-quick-insert-bar')
      .first()
      .getByTestId('schedule-quick-insert')
      .click()
    await page.getByTestId('add-schedule-item-blank').click()
    await field.fill('Prayer')
    await page.getByTestId('item-note-save').click()
    await expect(rows(page)).toHaveCount(5)
    await expect(rows(page).nth(1)).toContainText('Prayer')
    await expect(rows(page).nth(1)).toContainText('Blank screen')
  })

  await test.step('the presentation goes over it: the screen is empty, then goes on', async () => {
    const screen = await context.newPage()
    await screen.goto(`/screen/${f.screen}`)
    const live = page.locator('.ring-live')
    await rows(page).first().click()
    await page.getByTestId('schedule-sub-item-0').click()
    await expect(screen.locator('body')).toContainText('First song words')

    await page.keyboard.press('ArrowRight')
    await expect(rows(page).nth(1).locator('.ring-live')).toBeVisible()
    await expect(live).toHaveCount(1)
    await expect(screen.locator('body')).not.toContainText('First song words')
    for (const word of ['Prayer', 'Blank', 'Piano', 'Welcome']) {
      await expect(screen.locator('body')).not.toContainText(word)
    }

    await page.keyboard.press('ArrowRight')
    await expect(screen.locator('body')).toContainText('Welcome')
    await screen.close()
  })

  await test.step('a note is changed by a tap on it, and emptied it is gone', async () => {
    await note.click()
    await expect(field).toHaveValue('Piano starts alone')
    await field.fill('')
    await page.getByTestId('item-note-save').click()
    await expect(note).toHaveCount(0)
    expect((await itemsOf(request))[0].note).toBeNull()
  })
})
