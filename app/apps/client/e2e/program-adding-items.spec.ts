import {
  type APIRequestContext,
  expect,
  type Locator,
  test,
} from '@playwright/test'

/**
 * Preparing Sunday's presentation (QA of the presenting flows): starting one
 * with nothing in it says what to add rather than "try again"; Bible verses
 * open titled for what they add, with a reading ready to type in; and a slide
 * added from the menu closes it instead of opening the menu again.
 *
 * The add window's search (CH-436): whatever is typed is found and added with
 * the keyboard alone, and Enter never adds anything but the match for what was
 * typed last, or the one the arrows chose.
 */

test.use({ viewport: { width: 1440, height: 900 } })

async function createProgram(request: APIRequestContext) {
  const res = await request.post('/api/schedules', {
    data: { title: `E2E Adding ${Date.now()}` },
  })
  expect(res.ok()).toBeTruthy()
  return (await res.json()).data.id as number
}

async function itemCount(request: APIRequestContext, id: number) {
  const res = await request.get(`/api/schedules/${id}`)
  return ((await res.json()).data.items as unknown[]).length
}

test('adding to an empty presentation: Start asks first, verses come ready, an announcement reads as its text', async ({
  page,
  request,
}) => {
  await test.step('Start on an empty presentation says to add something first', async () => {
    const id = await createProgram(request)
    try {
      const runRequests: string[] = []
      page.on('request', (r) => {
        if (r.url().endsWith(`/api/schedules/${id}/run`))
          runRequests.push(r.url())
      })
      await page.goto(`/schedules/${id}`)
      await page.getByTestId('schedule-run-button').click()

      await expect(
        page.getByText(
          /Adaugă întâi o cântare sau versete|Add a song or Bible verses first/,
        ),
      ).toBeVisible()
      await expect(
        page.getByText(/nu a putut porni|Couldn’t start the presentation/),
      ).toHaveCount(0)
      expect(runRequests).toHaveLength(0)
    } finally {
      await request.delete(`/api/schedules/${id}`)
    }
  })
  await test.step('Bible verses open with a reading ready, and adding them closes the menu', async () => {
    const id = await createProgram(request)
    try {
      await page.goto(`/schedules/${id}`)
      await page.getByTestId('schedule-add-item').click()
      await page.getByTestId('add-schedule-item-verseteTineri').click()

      const modal = page.getByTestId('insert-slide-modal')
      await expect(
        modal.getByRole('heading', {
          name: /^(Versete biblice|Bible verses)$/,
        }),
      ).toBeVisible()
      const name = modal.getByPlaceholder(/^(Nume|Name)/)
      await expect(name).toHaveCount(1)
      await expect(name).toBeFocused()

      await page.keyboard.type('Ana')
      await modal.getByPlaceholder(/Gen 1:1/).fill('Ioan 3:16')
      await expect(modal.getByText('Ioan 3:16', { exact: true })).toBeVisible()
      await modal.getByRole('button', { name: /^(Adaugă|Add)$/ }).click()

      await expect(modal).toBeHidden()
      await expect.poll(() => itemCount(request, id)).toBe(1)
      await expect(page.getByTestId('add-schedule-item-modal')).toBeHidden()
    } finally {
      await request.delete(`/api/schedules/${id}`)
    }
  })
  await test.step('an announcement added from the menu closes it and its row reads as its text; Cancel goes back to the menu', async () => {
    const id = await createProgram(request)
    try {
      await page.goto(`/schedules/${id}`)
      const menu = page.getByTestId('add-schedule-item-modal')
      const announcement = /^(Anunț|Announcement)$/

      await page.getByTestId('schedule-add-item').click()
      await page.getByTestId('add-schedule-item-announcement').click()
      const modal = page.getByTestId('insert-slide-modal')
      await expect(
        modal.getByRole('heading', { name: announcement }),
      ).toBeVisible()
      await modal.getByRole('button', { name: /^(Anulează|Cancel)$/ }).click()
      await expect(menu).toBeVisible()

      await page.getByTestId('add-schedule-item-announcement').click()
      await modal
        .getByTestId('insert-slide-content')
        .locator('[contenteditable]')
        .click()
      await page.keyboard.type('Bine ați venit!')
      await modal.getByRole('button', { name: /^(Adaugă|Add)$/ }).click()

      await expect(modal).toBeHidden()
      await expect.poll(() => itemCount(request, id)).toBe(1)
      await expect(menu).toBeHidden()
      // Its row reads as its text, not as one more "Announcement".
      const row = page.getByTestId('schedule-item')
      await expect(row.getByText('Bine ați venit!').first()).toBeVisible()
      await expect(row.getByText(announcement)).toHaveCount(0)
    } finally {
      await request.delete(`/api/schedules/${id}`)
    }
  })
})

/**
 * Letters only: the song search is fuzzy, a number matches numbered titles.
 * With an x first, which no kind of item begins with: what one letter finds
 * beside a kind stays listed until the songs are found too.
 */
const uniqueWord = () =>
  `x${Array.from(crypto.getRandomValues(new Uint8Array(9)), (byte) =>
    String.fromCharCode(97 + (byte % 26)),
  ).join('')}`

for (const { on, viewport, theme } of [
  { on: 'a computer', viewport: { width: 1440, height: 900 }, theme: 'light' },
  { on: 'a phone', viewport: { width: 390, height: 844 }, theme: 'dark' },
]) {
  test(`songs come in the order of the songs page, their key in its yellow, on ${on}`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize(viewport)
    await page.route('**/api/settings/app_settings/theme', (route) =>
      route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
    )
    const word = uniqueWord()
    const id = await createProgram(request)
    const songIds: number[] = []
    for (const [title, keyLine] of [
      [word, null],
      [`${word} alb`, 'Re major'],
      [`${word}ul negru`, 'Sol major'],
      [`Un ${word}`, null],
    ]) {
      const res = await request.post('/api/songs', {
        data: { title, keyLine, slides: [{ content: 'Strofa', sortOrder: 0 }] },
      })
      songIds.push((await res.json()).data.id)
    }
    const inKey = (list: Locator) =>
      list
        .getByText('Re major', { exact: true })
        .evaluate((key) => getComputedStyle(key).color)

    try {
      const orders: string[][] = []
      // A space after the last word, as phone keyboards leave, says it is whole.
      for (const typed of [word, `${word} `]) {
        await page.goto('/songs')
        await expect(page.locator('html')).toHaveClass(new RegExp(theme))
        const answered = page.waitForResponse(
          (response) =>
            response.url().includes('/api/songs/search') &&
            new URL(response.url()).searchParams.get('q') === typed,
        )
        await page.getByTestId('songs-search').fill(typed)
        const { data } = await (await answered).json()
        const order = data.map(({ title }: { title: string }) => title)
        await expect(page.getByTestId('song-card-title')).toHaveText(order)
        const yellow = await inKey(page.locator('main'))
        orders.push(order)

        await page.goto(`/schedules/${id}`)
        await page.getByTestId('schedule-add-item').click()
        await page.getByTestId('add-item-search').fill(typed)
        const matches = page.getByTestId('add-item-match')
        await expect(matches).toHaveCount(order.length)
        await expect
          .poll(async () =>
            (await matches.allInnerTexts()).map((text) => text.split('\n')[0]),
          )
          .toEqual(order)
        expect(await inKey(page.getByRole('listbox'))).toBe(yellow)
      }
      // Not a case any order would pass: the very name isn't first, and the
      // space changes what is found.
      expect(orders[0][0]).not.toBe(word)
      expect(orders[1]).not.toEqual(orders[0])
    } finally {
      for (const songId of songIds) await request.delete(`/api/songs/${songId}`)
      await request.delete(`/api/schedules/${id}`)
    }
  })
}

test.describe('The add window, by keyboard alone', () => {
  let id: number
  let songs: { id: number; title: string }[]
  let otherId: number
  const word = uniqueWord()

  test.beforeEach(async ({ page, request }) => {
    id = await createProgram(request)
    songs = await Promise.all(
      ['alb', 'negru'].map(async (colour) => {
        const title = `${word} ${colour}`
        const res = await request.post('/api/songs', {
          data: {
            title,
            slides: [{ content: `<p>Strofa ${colour}</p>`, sortOrder: 0 }],
          },
        })
        return { id: (await res.json()).data.id as number, title }
      }),
    )
    const other = await request.post('/api/schedules', {
      data: { title: `Seara ${word}` },
    })
    otherId = (await other.json()).data.id
    await page.goto(`/schedules/${id}`)
    await expect(page.getByTestId('schedule-add-item')).toBeVisible()
  })

  test.afterEach(async ({ request }) => {
    for (const song of songs) await request.delete(`/api/songs/${song.id}`)
    await request.delete(`/api/schedules/${id}`)
    await request.delete(`/api/schedules/${otherId}`)
  })

  /** What the program holds, in its order. */
  async function items(request: APIRequestContext) {
    const res = await request.get(`/api/schedules/${id}`)
    const found = (await res.json()).data.items as {
      songId: number | null
      childScheduleId: number | null
      itemType: string
      verseteTineriEntries: { reference: string }[]
    }[]
    return found.map(
      (item) =>
        item.songId ??
        item.childScheduleId ??
        item.verseteTineriEntries[0]?.reference ??
        item.itemType,
    )
  }

  test('a song, verses and another presentation go in one after the other', async ({
    page,
    request,
  }) => {
    const window = page.getByTestId('add-schedule-item-modal')
    const search = page.getByTestId('add-item-search')
    const chosen = window.getByRole('option', { selected: true })

    await page.keyboard.press('ControlOrMeta+k')
    await expect(search).toBeFocused()
    await page.keyboard.type(songs[1].title)
    await expect(chosen).toContainText(songs[1].title)
    // Read before it is added.
    await expect(
      window.getByTestId('add-schedule-item-preview-slide'),
    ).toContainText('Strofa negru')
    await page.keyboard.press('Enter')
    await expect(window).toBeHidden()
    await expect.poll(() => items(request)).toEqual([songs[1].id])

    // From the Add button, which has the keyboard again after each one.
    const add = page.getByTestId('schedule-add-item')
    await add.focus()
    await page.keyboard.press('Enter')
    await expect(search).toBeFocused()
    // By the name it has in English too, in a Romanian Bible.
    await page.keyboard.type('John 3 16-17')
    await expect(chosen).toContainText('Ioan 3:16-17')
    await expect(window.getByTestId('add-item-verse')).toHaveCount(2)
    await page.keyboard.press('Enter')
    await expect(window).toBeHidden()

    await expect(add).toBeFocused()
    await page.keyboard.press('Enter')
    await page.keyboard.type(`seara ${word}`)
    // Its very name goes before the songs that only have a word of it.
    await expect(chosen).toContainText(`Seara ${word}`)
    await page.keyboard.press('Enter')
    await expect(window).toBeHidden()
    await expect
      .poll(() => items(request))
      .toEqual([songs[1].id, 'Ioan 3:16-17', otherId])
  })

  test('Enter pressed right after the last letter adds what was typed, never what was listed before', async ({
    page,
    request,
  }) => {
    await page.keyboard.press('ControlOrMeta+k')
    const chosen = page.getByRole('option', { selected: true })
    await page.keyboard.type(songs[0].title)
    await expect(chosen).toContainText(songs[0].title)

    // The other song is asked for, and the search takes its time.
    let answer = () => {}
    const isAnswered = new Promise<void>((resolve) => {
      answer = resolve
    })
    await page.route(/\/api\/songs\/search.*negru/, async (route) => {
      await isAnswered
      await route.continue()
    })
    const search = page.getByTestId('add-item-search')
    await search.fill(songs[1].title)
    await page.keyboard.press('Enter')
    // The list still holds the first one, but no longer as the one Enter takes.
    await expect(page.getByRole('option').first()).toContainText(songs[0].title)
    await expect(chosen).toHaveCount(0)
    // Time is what is tested here: nothing may be added while the search has
    // not answered.
    await page.waitForTimeout(500)
    expect(await items(request)).toEqual([])

    answer()
    await expect(page.getByTestId('add-schedule-item-modal')).toBeHidden()
    await expect.poll(() => items(request)).toEqual([songs[1].id])
  })

  test('the next one can be asked for while the last is still being saved', async ({
    page,
    request,
  }) => {
    let save = () => {}
    const isSaved = new Promise<void>((resolve) => {
      save = resolve
    })
    await page.route(`**/api/schedules/${id}/items`, async (route) => {
      await isSaved
      await route.continue()
    })
    const chosen = page.getByRole('option', { selected: true })
    await page.keyboard.press('ControlOrMeta+k')
    // The same keys start over in a window that is open.
    await page.keyboard.type('zzqqxxw')
    await expect(page.getByTestId('add-item-nothing')).toBeVisible()
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type(songs[0].title)
    await expect(chosen).toContainText(songs[0].title)
    await page.keyboard.press('Enter')
    // At once: nothing typed now may land on the window before.
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type(songs[1].title)
    await expect(page.getByTestId('add-item-search')).toHaveValue(
      songs[1].title,
    )
    await expect(chosen).toContainText(songs[1].title)
    await page.keyboard.press('Enter')
    save()
    await expect
      .poll(() => items(request))
      .toEqual(songs.map((song) => song.id))
  })

  test('one asked for before it is found is added in its turn, behind the next window', async ({
    page,
    request,
  }) => {
    let answer = () => {}
    const isAnswered = new Promise<void>((resolve) => {
      answer = resolve
    })
    await page.route(/\/api\/songs\/search/, async (route) => {
      await isAnswered
      await route.continue()
    })
    const search = page.getByTestId('add-item-search')
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type(songs[1].title)
    await page.keyboard.press('Enter')
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type('Ioan 3:16')
    await expect(search).toHaveValue('Ioan 3:16')
    await expect(page.getByRole('option', { selected: true })).toContainText(
      'Ioan 3:16',
    )
    await page.keyboard.press('Enter')
    await expect(search).toBeHidden()

    // In the order they were asked for, though the verses were found first.
    answer()
    await expect.poll(() => items(request)).toEqual([songs[1].id, 'Ioan 3:16'])
  })

  test('leaving the page loses nothing without a word', async ({
    page,
    request,
  }) => {
    let goOn = () => {}
    const isLeft = new Promise<void>((resolve) => {
      goOn = resolve
    })
    await page.route(`**/api/schedules/${id}/items`, async (route) => {
      await isLeft
      await route.continue()
    })
    await page.route(/\/api\/songs\/search/, async (route) => {
      await isLeft
      await route.continue()
    })
    const chosen = page.getByRole('option', { selected: true })
    // Two found, the first still being saved, and one still looked for.
    for (const verse of ['Ioan 3:16', 'Ioan 1:1']) {
      await page.keyboard.press('ControlOrMeta+k')
      await page.keyboard.type(verse)
      await expect(chosen).toContainText(verse)
      await page.keyboard.press('Enter')
    }
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type(songs[0].title)
    await page.keyboard.press('Enter')
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('add-schedule-item-modal')).toBeHidden()

    await page.locator('a[href^="/bible"]').first().click()
    await expect(page).toHaveURL(/\/bible/)
    await expect(
      page.getByText(new RegExp(`${songs[0].title}.*(nu s-a adăugat|was not)`)),
    ).toBeVisible()
    goOn()
    await expect.poll(() => items(request)).toEqual(['Ioan 3:16', 'Ioan 1:1'])
  })

  test('an arrow pressed before the results are up counts in the ones to come', async ({
    page,
    request,
  }) => {
    let answer = () => {}
    const isAnswered = new Promise<void>((resolve) => {
      answer = resolve
    })
    await page.route(/\/api\/songs\/search/, async (route) => {
      await isAnswered
      await route.continue()
    })
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type(word)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    answer()
    await expect(page.getByTestId('add-schedule-item-modal')).toBeHidden()
    // The second song found, never the second kind of the list before.
    await expect.poll(() => items(request)).toHaveLength(1)
    const res = await request.get(`/api/songs/search?q=${word}`)
    const second = (await res.json()).data[1].id as number
    expect(await items(request)).toEqual([second])
  })

  test('what is found first is not put aside under Enter by what is found later', async ({
    page,
    request,
  }) => {
    let answer = () => {}
    const isAnswered = new Promise<void>((resolve) => {
      answer = resolve
    })
    await page.route(/\/api\/songs\/search/, async (route) => {
      await isAnswered
      await route.continue()
    })
    // The presentation is known at once; songs by that word come late.
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type(word)
    const program = page
      .getByRole('option')
      .filter({ hasText: `Seara ${word}` })
    // Time is what is tested here: it isn't offered as the first one while
    // something may still come in above it.
    await page.waitForTimeout(500)
    await expect(program).toHaveCount(0)

    answer()
    await expect(program).toBeVisible()
    const chosen = page.getByRole('option', { selected: true })
    const title = (await chosen.innerText()).split('\n')[0]
    await page.keyboard.press('Enter')
    const added = songs.filter((song) => song.title === title)
    expect(added).toHaveLength(1)
    await expect.poll(() => items(request)).toEqual([added[0].id])
  })

  test('an announcement is written and saved, and the other windows have the keyboard where they work', async ({
    page,
    request,
  }) => {
    const search = page.getByTestId('add-item-search')
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type('an')
    await page.keyboard.press('Enter')
    const slide = page.getByTestId('insert-slide-modal')
    await expect(slide.locator('[contenteditable]')).toBeFocused()
    await page.keyboard.type('Bine ați venit la noi')
    // Escape never throws away what is written.
    await page.keyboard.press('Escape')
    await expect(slide.locator('[contenteditable]')).toHaveText(
      'Bine ați venit la noi',
    )
    await page.keyboard.press('ControlOrMeta+Enter')
    await expect(slide).toBeHidden()
    await expect(page.getByTestId('schedule-item')).toContainText(
      'Bine ați venit la noi',
    )

    // None opens on its close button, where a second Enter would shut it.
    for (const [kind, opened] of [
      ['video', 'video-item-dialog'],
      ['verses', 'verses-item-dialog'],
      ['program', 'add-program'],
    ]) {
      await page.keyboard.press('ControlOrMeta+k')
      await expect(search).toBeFocused()
      await page.getByTestId(`add-schedule-item-${kind}`).click()
      const dialog = page.getByTestId(opened)
      await expect(dialog.locator('[data-body] :focus')).toHaveCount(1)
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
      await page.keyboard.press('Escape')
      await expect(search).toBeHidden()
    }
    expect(await items(request)).toHaveLength(1)
  })

  test('an announcement has the keyboard where it is written, never on its X', async ({
    page,
  }) => {
    // On a busy computer the text comes after its window: what has the
    // keyboard meanwhile must do nothing with an Enter.
    const opened = await page.evaluateHandle(() => {
      const onButton: boolean[] = []
      const { showModal } = HTMLDialogElement.prototype
      HTMLDialogElement.prototype.showModal = function () {
        showModal.call(this)
        queueMicrotask(() =>
          onButton.push(!!document.activeElement?.closest('button')),
        )
      }
      return onButton
    })
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type('an')
    await page.keyboard.press('Enter')
    const slide = page.getByTestId('insert-slide-modal')
    await expect(slide.locator('[contenteditable]')).toBeFocused()
    expect((await opened.jsonValue()).at(-1)).toBe(false)
  })

  test('left open, the window does nothing from another page, and is back with its page', async ({
    page,
    request,
  }) => {
    const window = page.getByTestId('add-schedule-item-modal')
    const search = page.getByTestId('add-item-search')
    const chosen = page.getByRole('option', { selected: true })
    const add = page.getByTestId('schedule-add-item')
    await page.locator('a[href^="/gallery"]').first().click()
    // The address changes first: until it is gone, the keys are still its own.
    await expect(add).toHaveCount(0)
    // The presentation behind it answers no key.
    await page.keyboard.press('ControlOrMeta+k')
    await page.goBack()
    await expect(add).toBeVisible()
    await expect(window).toHaveCount(0)

    // It answers its keys once it runs again, right after its first paint.
    await expect(async () => {
      await page.keyboard.press('ControlOrMeta+k')
      await expect(search).toBeFocused({ timeout: 500 })
    }).toPass()
    await page.keyboard.type('Ioan 3:16')
    await expect(chosen).toContainText('Ioan 3:16')
    await page.goForward()
    await expect(page).toHaveURL(/\/gallery/)
    await expect(window).toHaveCount(0)
    await page.keyboard.press('Enter')
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type('Ioan 1:1')
    await page.keyboard.press('Enter')
    // Time is what is tested here: nothing is added meanwhile.
    await page.waitForTimeout(500)
    await expect(window).toHaveCount(0)
    expect(await items(request)).toEqual([])

    await page.goBack()
    await expect(search).toHaveValue('Ioan 3:16')
    await expect(search).toBeFocused()
    await expect(chosen).toContainText('Ioan 3:16')
    await page.keyboard.press('Enter')
    await expect.poll(() => items(request)).toEqual(['Ioan 3:16'])
  })

  test('the mouse resting over the list makes no other row look chosen', async ({
    page,
  }) => {
    await page.mouse.move(720, 450)
    await page.keyboard.press('ControlOrMeta+k')
    const rows = page.getByRole('option')
    await expect(rows.first()).toBeVisible()
    const filled = () =>
      rows.evaluateAll(
        (all) =>
          all.filter(
            (row) =>
              getComputedStyle(row).backgroundColor !== 'rgba(0, 0, 0, 0)',
          ).length,
      )
    await expect.poll(filled).toBe(1)
    await page.keyboard.press('ArrowDown')
    await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'true')
    await expect.poll(filled).toBe(1)
  })

  test('a book is found by its whole name, of several words too', async ({
    page,
  }) => {
    await page.keyboard.press('ControlOrMeta+k')
    const search = page.getByTestId('add-item-search')
    const chosen = page.getByRole('option', { selected: true })
    // As the app writes them, and what they are called in English.
    for (const [typed, found] of [
      ['Faptele apostolilor 2:4', 'Faptele apostolilor 2:4'],
      ['Cântarea cântărilor 2:4', 'Cântarea cântărilor 2:4'],
      ['Plângerile lui Ieremia 3:22', 'Plângerile lui Ieremia 3:22'],
      ['Song of Solomon 1:2', 'Cântarea cântărilor 1:2'],
    ]) {
      await search.fill(typed)
      await expect(chosen).toContainText(found)
    }
  })

  test('Enter held down a moment too long adds nothing one did not choose', async ({
    page,
    request,
  }) => {
    const window = page.getByTestId('add-schedule-item-modal')
    await page.keyboard.press('ControlOrMeta+k')
    await expect(page.getByTestId('add-item-search')).toBeFocused()
    // As a keyboard repeats it, onto the library it opens and its songs.
    await page.keyboard.down('Enter')
    await expect(window.getByTestId('song-picker-search')).toBeFocused()
    await expect(window.getByTestId('song-picker-row').first()).toBeVisible()
    for (let times = 0; times < 20; times++) {
      await page.keyboard.down('Enter')
      await page.evaluate(() => new Promise(requestAnimationFrame))
    }
    await page.keyboard.up('Enter')
    await expect(window).toBeVisible()
    expect(await items(request)).toEqual([])
  })

  test('a kind is found by its name, and Escape leads back out', async ({
    page,
    request,
  }) => {
    const window = page.getByTestId('add-schedule-item-modal')
    await page.keyboard.press('ControlOrMeta+k')
    // With or without its diacritics, in either language.
    await page.keyboard.type('an')
    const kind = window.getByTestId('add-schedule-item-announcement')
    await expect(kind).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Enter')
    const slide = page.getByTestId('insert-slide-modal')
    await expect(slide.locator('[contenteditable]')).toBeFocused()

    // The song library, and back to the search as it was left.
    await page.keyboard.press('Escape')
    await expect(slide).toBeHidden()
    await expect(page.getByTestId('add-item-search')).toBeFocused()
    await page.keyboard.press('Enter')
    const library = window.getByTestId('song-picker-search')
    await expect(library).toBeFocused()
    await page.keyboard.type(word)
    const rows = window.getByTestId('song-picker-row')
    await expect(rows.filter({ hasText: word })).toHaveCount(2)
    await page.keyboard.press('ArrowDown')
    const second = await rows.nth(1).innerText()
    await page.keyboard.press('Enter')
    await expect(window.getByRole('heading')).toContainText(
      second.split('\n')[0],
    )
    await page.keyboard.press('Escape')
    await expect(library).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('add-item-search')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(window).toBeHidden()
    expect(await items(request)).toEqual([])
  })
})
