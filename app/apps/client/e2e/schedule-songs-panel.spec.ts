import { expect, test } from '@playwright/test'

import { showSungMarks } from './helpers/show-sung-marks'

/**
 * The Programe work on the song page:
 *  1. The per-schedule "already sung" marker (API contract + scoping).
 *  2. The Programe panel in the song page's right column — tabs, check, remove.
 *  3. The Programe toolbar modal that stages a selection and only applies on
 *     Save.
 *  4. The merged add-item modal on the program page: one dialog, song search as
 *     a second step, back arrow returns to the type menu.
 */

interface CreatedSong {
  id: number
  title: string
}

async function createSong(
  request: import('@playwright/test').APIRequestContext,
  title: string,
): Promise<CreatedSong> {
  const res = await request.post('/api/songs', {
    data: { title, slides: [{ content: title, sortOrder: 0 }] },
  })
  const { data } = await res.json()
  return data
}

async function createSchedule(
  request: import('@playwright/test').APIRequestContext,
  title: string,
): Promise<{ id: number; title: string }> {
  const res = await request.post('/api/schedules', { data: { title } })
  const { data } = await res.json()
  return data
}

test.describe('Programe panel on the song page', () => {
  let restoreSungMarks: () => Promise<void>
  test.beforeEach(async ({ request }) => {
    restoreSungMarks = await showSungMarks(request)
  })
  test.afterEach(() => restoreSungMarks())

  test("the Programe panel lists, searches and marks a program's songs and readings; the sung marker is per program", async ({
    page,
    request,
  }) => {
    await test.step('lists the program songs, searches them and marks one sung', async () => {
      const uniq = Date.now()
      const songA = await createSong(request, `E2E Panel A ${uniq}`)
      const songB = await createSong(request, `E2E Panel B ${uniq}`)
      const schedule = await createSchedule(request, `E2E Panel Prog ${uniq}`)

      try {
        await request.post(`/api/schedules/${schedule.id}/items`, {
          data: { songId: songA.id },
        })
        await request.post(`/api/schedules/${schedule.id}/items`, {
          data: { songId: songB.id },
        })

        await page.addInitScript((scheduleId: number) => {
          window.localStorage.setItem('song-detail:schedules-open', 'true')
          window.localStorage.setItem(
            'songPage.selectedScheduleId',
            String(scheduleId),
          )
        }, schedule.id)
        await page.setViewportSize({ width: 1400, height: 900 })
        await page.goto(`/songs/${songA.id}`)
        await page.waitForLoadState('networkidle')

        const panel = page.getByTestId('schedule-songs-panel')
        await expect(panel).toBeVisible({ timeout: 10000 })

        const rowA = panel
          .getByTestId('schedule-song-item')
          .filter({ hasText: `E2E Panel A ${uniq}` })
        const rowB = panel
          .getByTestId('schedule-song-item')
          .filter({ hasText: `E2E Panel B ${uniq}` })
        await expect(rowA).toBeVisible({ timeout: 10000 })
        await expect(rowB).toBeVisible()

        // Mark A sung from the panel; it reaches the server.
        await rowA.getByTestId('schedule-song-sung-toggle').click()
        await expect
          .poll(
            async () => {
              const res = await request.get(`/api/schedules/${schedule.id}`)
              const { data } = await res.json()
              return data.items.find(
                (i: { songId: number }) => i.songId === songA.id,
              )?.isSung
            },
            { timeout: 10000 },
          )
          .toBe(true)

        // Search hides behind the header magnifier and narrows the list; closing
        // it clears the query and brings everything back.
        await panel.getByTestId('schedule-search-toggle').click()
        await panel
          .getByTestId('schedule-search-input')
          .fill(`E2E Panel A ${uniq}`)
        await expect(rowA).toBeVisible()
        await expect(rowB).toHaveCount(0)

        await panel.getByTestId('schedule-search-toggle').click()
        await expect(panel.getByTestId('schedule-search-input')).toHaveCount(0)
        await expect(rowA).toBeVisible()
        await expect(rowB).toBeVisible()

        // The X drops the song from the program.
        await rowB.getByTestId('schedule-song-remove').click()
        await expect
          .poll(
            async () => {
              const res = await request.get(`/api/schedules/${schedule.id}`)
              const { data } = await res.json()
              return data.items.length
            },
            { timeout: 10000 },
          )
          .toBe(1)
      } finally {
        await request.delete(`/api/schedules/${schedule.id}`).catch(() => {})
        await request.delete(`/api/songs/${songA.id}`).catch(() => {})
        await request.delete(`/api/songs/${songB.id}`).catch(() => {})
      }
    })
    await test.step('lists the program readings and marks one read', async () => {
      const uniq = Date.now()
      const schedule = await createSchedule(request, `E2E Bible Prog ${uniq}`)

      try {
        // Add a passage the same way the schedule editor does.
        const translations = await request.get('/api/bible/translations')
        const translation = (await translations.json()).data?.[0]
        test.skip(!translation, 'no bible translation seeded')

        const added = await request.post(
          `/api/schedules/${schedule.id}/items`,
          {
            data: {
              biblePassage: {
                translationId: translation.id,
                translationAbbreviation: translation.abbreviation,
                bookCode: 'JHN',
                bookName: 'Ioan',
                startChapter: 3,
                startVerse: 16,
                endChapter: 3,
                endVerse: 16,
              },
            },
          },
        )
        test.skip(added.status() !== 201, 'passage could not be created')

        await page.addInitScript((scheduleId: number) => {
          window.localStorage.setItem('bible-history-collapsed', 'false')
          window.localStorage.setItem('bible:programs-open', 'true')
          window.localStorage.setItem(
            'songPage.selectedScheduleId',
            String(scheduleId),
          )
        }, schedule.id)
        await page.setViewportSize({ width: 1400, height: 900 })
        await page.goto('/bible')
        await page.waitForLoadState('networkidle')

        const panel = page.getByTestId('schedule-songs-panel')
        await expect(panel).toBeVisible({ timeout: 10000 })

        const row = panel.getByTestId('schedule-versete-tineri-item').first()
        await expect(row).toBeVisible({ timeout: 10000 })
        await expect(row).toContainText('Ioan 3:16')

        // The read marker is the same per-program marker songs use.
        await row.getByTestId('schedule-slide-sung-toggle').click()
        await expect
          .poll(
            async () => {
              const res = await request.get(`/api/schedules/${schedule.id}`)
              const { data } = await res.json()
              return data.items[0]?.isSung
            },
            { timeout: 10000 },
          )
          .toBe(true)
      } finally {
        await request.delete(`/api/schedules/${schedule.id}`).catch(() => {})
      }
    })
    await test.step("the sung marker is per program, and another program's item is refused", async () => {
      await test.step('is scoped per program, so the same song can differ between them', async () => {
        const uniq = Date.now()
        const song = await createSong(request, `E2E Sched Song ${uniq}`)
        const scheduleA = await createSchedule(request, `E2E Program A ${uniq}`)
        const scheduleB = await createSchedule(request, `E2E Program B ${uniq}`)

        try {
          const addA = await request.post(
            `/api/schedules/${scheduleA.id}/items`,
            {
              data: { songId: song.id },
            },
          )
          const addB = await request.post(
            `/api/schedules/${scheduleB.id}/items`,
            {
              data: { songId: song.id },
            },
          )
          const itemA = (await addA.json()).data
          const itemB = (await addB.json()).data

          // Fresh items are not sung, and carry the metadata the panel renders.
          expect(itemA.isSung).toBe(false)
          expect(itemA.sungAt).toBeNull()
          expect(itemA.song).toHaveProperty('tagNames')
          expect(Array.isArray(itemA.song.tagNames)).toBe(true)
          expect(itemA).toHaveProperty('keyLine')

          // Mark it sung in program A only.
          const marked = await request.put(
            `/api/schedules/${scheduleA.id}/items/${itemA.id}/sung`,
            { data: { isSung: true } },
          )
          expect(marked.status()).toBe(200)
          expect((await marked.json()).data.success).toBe(true)

          const afterA = await request.get(`/api/schedules/${scheduleA.id}`)
          const storedA = (await afterA.json()).data.items.find(
            (i: { id: number }) => i.id === itemA.id,
          )
          expect(storedA.isSung).toBe(true)
          expect(storedA.sungAt).toBeGreaterThan(0)

          // Program B is untouched — the marker belongs to the program, not the song.
          const afterB = await request.get(`/api/schedules/${scheduleB.id}`)
          const storedB = (await afterB.json()).data.items.find(
            (i: { id: number }) => i.id === itemB.id,
          )
          expect(storedB.isSung).toBe(false)

          // Unmarking clears the timestamp again.
          await request.put(
            `/api/schedules/${scheduleA.id}/items/${itemA.id}/sung`,
            { data: { isSung: false } },
          )
          const cleared = await request.get(`/api/schedules/${scheduleA.id}`)
          const storedCleared = (await cleared.json()).data.items.find(
            (i: { id: number }) => i.id === itemA.id,
          )
          expect(storedCleared.isSung).toBe(false)
          expect(storedCleared.sungAt).toBeNull()
        } finally {
          await request.delete(`/api/schedules/${scheduleA.id}`).catch(() => {})
          await request.delete(`/api/schedules/${scheduleB.id}`).catch(() => {})
          await request.delete(`/api/songs/${song.id}`).catch(() => {})
        }
      })
      await test.step('marking an item that belongs to another program is refused', async () => {
        const uniq = Date.now()
        const song = await createSong(request, `E2E Sched Guard ${uniq}`)
        const owner = await createSchedule(request, `E2E Owner ${uniq}`)
        const other = await createSchedule(request, `E2E Other ${uniq}`)

        try {
          const added = await request.post(`/api/schedules/${owner.id}/items`, {
            data: { songId: song.id },
          })
          const item = (await added.json()).data

          const response = await request.put(
            `/api/schedules/${other.id}/items/${item.id}/sung`,
            { data: { isSung: true } },
          )
          expect(response.status()).toBe(404)
          expect((await response.json()).data.success).toBe(false)
        } finally {
          await request.delete(`/api/schedules/${owner.id}`).catch(() => {})
          await request.delete(`/api/schedules/${other.id}`).catch(() => {})
          await request.delete(`/api/songs/${song.id}`).catch(() => {})
        }
      })
    })
  })
})

test.describe('Programe modal from the song toolbar', () => {
  test("the toolbar's Programe dialog applies on Save to every ticked program, and its + row makes a new one", async ({
    page,
    request,
  }) => {
    await test.step('nothing is applied until Save, and Save applies to every ticked program', async () => {
      const uniq = Date.now()
      const song = await createSong(request, `E2E Modal Song ${uniq}`)
      const scheduleA = await createSchedule(request, `E2E Modal AAA ${uniq}`)
      const scheduleB = await createSchedule(request, `E2E Modal BBB ${uniq}`)

      try {
        await page.setViewportSize({ width: 1400, height: 900 })
        await page.goto(`/songs/${song.id}`)
        await page.waitForLoadState('networkidle')

        // Cancel must not touch anything.
        await page.getByTestId('song-add-to-schedule').click()
        const modal = page.getByTestId('add-song-to-schedule-modal')
        await expect(modal).toBeVisible({ timeout: 10000 })

        await modal
          .getByTestId('add-song-to-schedule-search')
          .fill(`E2E Modal AAA ${uniq}`)
        const optionA = modal
          .getByTestId('schedule-option')
          .filter({ hasText: `E2E Modal AAA ${uniq}` })
        await expect(optionA).toBeVisible()
        await optionA.click()
        await modal.getByTestId('add-song-to-schedule-cancel').click()
        await expect(modal).toBeHidden()

        const afterCancel = await request.get(`/api/schedules/${scheduleA.id}`)
        expect((await afterCancel.json()).data.items.length).toBe(0)

        // Now tick both programs and save.
        await page.getByTestId('song-add-to-schedule').click()
        await expect(modal).toBeVisible()

        await modal.getByTestId('add-song-to-schedule-search').fill(`${uniq}`)
        await modal
          .getByTestId('schedule-option')
          .filter({ hasText: `E2E Modal AAA ${uniq}` })
          .click()
        await modal
          .getByTestId('schedule-option')
          .filter({ hasText: `E2E Modal BBB ${uniq}` })
          .click()
        await modal.getByTestId('add-song-to-schedule-save').click()
        await expect(modal).toBeHidden({ timeout: 10000 })

        for (const schedule of [scheduleA, scheduleB]) {
          await expect
            .poll(
              async () => {
                const res = await request.get(`/api/schedules/${schedule.id}`)
                const { data } = await res.json()
                return data.items.map((i: { songId: number }) => i.songId)
              },
              { timeout: 10000 },
            )
            .toEqual([song.id])
        }
      } finally {
        await request.delete(`/api/schedules/${scheduleA.id}`).catch(() => {})
        await request.delete(`/api/schedules/${scheduleB.id}`).catch(() => {})
        await request.delete(`/api/songs/${song.id}`).catch(() => {})
      }
    })
    await test.step('the + row creates a brand-new program on Save', async () => {
      const uniq = Date.now()
      const song = await createSong(request, `E2E New Prog Song ${uniq}`)
      const newProgramTitle = `E2E Created Prog ${uniq}`
      let createdId: number | null = null

      try {
        await page.setViewportSize({ width: 1400, height: 900 })
        await page.goto(`/songs/${song.id}`)
        await page.waitForLoadState('networkidle')

        await page.getByTestId('song-add-to-schedule').click()
        const modal = page.getByTestId('add-song-to-schedule-modal')
        await expect(modal).toBeVisible({ timeout: 10000 })

        await modal.getByTestId('add-song-to-schedule-new').click()
        const draft = modal.getByTestId('schedule-draft-row')
        await expect(draft).toBeVisible()
        await draft.locator('input').fill(newProgramTitle)

        await modal.getByTestId('add-song-to-schedule-save').click()
        await expect(modal).toBeHidden({ timeout: 10000 })

        // The program exists and holds the song.
        await expect
          .poll(
            async () => {
              const res = await request.get('/api/schedules')
              const { data } = await res.json()
              const created = data.find(
                (s: { title: string }) => s.title === newProgramTitle,
              )
              createdId = created?.id ?? null
              return created?.songCount ?? 0
            },
            { timeout: 10000 },
          )
          .toBe(1)
      } finally {
        if (createdId) {
          await request.delete(`/api/schedules/${createdId}`).catch(() => {})
        }
        await request.delete(`/api/songs/${song.id}`).catch(() => {})
      }
    })
  })
})

test.describe('Add-item modal on the program page', () => {
  test('the add-item dialog searches songs in a step and previews one before adding it', async ({
    page,
    request,
  }) => {
    await test.step('song search is a step inside the same dialog, with a back arrow', async () => {
      const uniq = Date.now()
      const song = await createSong(request, `E2E Picker Song ${uniq}`)
      const schedule = await createSchedule(request, `E2E Picker Prog ${uniq}`)

      try {
        await page.setViewportSize({ width: 1400, height: 900 })
        await page.goto(`/schedules/${schedule.id}`)
        await page.waitForLoadState('networkidle')

        await page.getByTestId('schedule-add-item').click()
        const modal = page.getByTestId('add-schedule-item-modal')
        await expect(modal).toBeVisible({ timeout: 10000 })

        // Step 1: the type menu.
        await expect(modal.getByTestId('add-schedule-item-song')).toBeVisible()
        await modal.getByTestId('add-schedule-item-song').click()

        // Step 2: the song search, still the same dialog — no second modal.
        await expect(page.getByTestId('add-schedule-item-modal')).toHaveCount(1)
        await expect(modal.getByTestId('song-picker-search')).toBeVisible()

        // The back arrow returns to the menu, so a change of mind is one click.
        await modal.getByTestId('add-schedule-item-back').click()
        await expect(
          modal.getByTestId('add-schedule-item-verseteTineri'),
        ).toBeVisible()

        // Forward again, search, and pick the song.
        await modal.getByTestId('add-schedule-item-song').click()
        await modal
          .getByTestId('song-picker-search')
          .fill(`E2E Picker Song ${uniq}`)
        const row = modal
          .getByTestId('song-picker-row')
          .filter({ hasText: `E2E Picker Song ${uniq}` })
        await expect(row).toBeVisible({ timeout: 10000 })
        await row.click()

        // Picking shows the song rather than adding it; adding is the footer.
        await expect(
          modal.getByTestId('add-schedule-item-preview'),
        ).toBeVisible()
        await modal.getByTestId('add-schedule-item-preview-add').click()

        await expect
          .poll(
            async () => {
              const res = await request.get(`/api/schedules/${schedule.id}`)
              const { data } = await res.json()
              return data.items.map((i: { songId: number }) => i.songId)
            },
            { timeout: 10000 },
          )
          .toEqual([song.id])
      } finally {
        await request.delete(`/api/schedules/${schedule.id}`).catch(() => {})
        await request.delete(`/api/songs/${song.id}`).catch(() => {})
      }
    })
    await test.step('picking a song previews it; nothing is added until the footer button', async () => {
      const uniq = Date.now()
      const title = `E2E Preview Song ${uniq}`
      const res = await request.post('/api/songs', {
        data: {
          title,
          slides: [
            { content: '<p>Strofa unu</p>', sortOrder: 0 },
            { content: '<p>Refren</p>', sortOrder: 1 },
          ],
        },
      })
      const song = (await res.json()).data
      const schedule = await createSchedule(request, `E2E Preview Prog ${uniq}`)

      try {
        await page.setViewportSize({ width: 1400, height: 900 })
        await page.goto(`/schedules/${schedule.id}`)
        await page.waitForLoadState('networkidle')

        await page.getByTestId('schedule-add-item').click()
        const modal = page.getByTestId('add-schedule-item-modal')
        await modal.getByTestId('add-schedule-item-song').click()
        await modal.getByTestId('song-picker-search').fill(title)

        const row = modal
          .getByTestId('song-picker-row')
          .filter({ hasText: title })
        await expect(row).toBeVisible({ timeout: 10000 })
        await row.click()

        // The content is shown in the same dialog — no second modal.
        await expect(page.getByTestId('add-schedule-item-modal')).toHaveCount(1)
        const preview = modal.getByTestId('add-schedule-item-preview')
        await expect(preview).toBeVisible()
        await expect(
          modal.getByTestId('add-schedule-item-preview-slide'),
        ).toHaveCount(2)
        await expect(preview).toContainText('Strofa unu')
        await expect(preview).toContainText('Refren')

        // Nothing was written by merely looking at it.
        const beforeAdd = await request.get(`/api/schedules/${schedule.id}`)
        expect((await beforeAdd.json()).data.items).toHaveLength(0)

        // Back goes to the search, with the query still in place.
        await modal.getByTestId('add-schedule-item-back').click()
        await expect(modal.getByTestId('song-picker-search')).toHaveValue(title)

        // Forward again and commit from the footer.
        await modal
          .getByTestId('song-picker-row')
          .filter({ hasText: title })
          .click()
        await modal.getByTestId('add-schedule-item-preview-add').click()

        await expect
          .poll(
            async () => {
              const r = await request.get(`/api/schedules/${schedule.id}`)
              const { data } = await r.json()
              return data.items.map((i: { songId: number }) => i.songId)
            },
            { timeout: 10000 },
          )
          .toEqual([song.id])
      } finally {
        await request.delete(`/api/schedules/${schedule.id}`).catch(() => {})
        await request.delete(`/api/songs/${song.id}`).catch(() => {})
      }
    })
  })
})

/**
 * The same Programe module on the Bible page, listing the program's verses
 * instead of its songs, plus the switches that make each panel show — and jump
 * to — the other module's content.
 */

test.describe('Programe panel - reordering a mixed list', () => {
  test('every kind reorders against every other kind', async ({
    page,
    request,
  }) => {
    // An unread notification from an earlier spec pops up for 12 seconds over
    // this panel's rows, and the mouse would drag that instead.
    expect((await request.post('/api/notifications/read')).ok()).toBe(true)

    const uniq = Date.now()
    const song = await createSong(request, `E2E Mixed Song ${uniq}`)
    const schedule = await createSchedule(request, `E2E Mixed Prog ${uniq}`)

    try {
      const translations = await request.get('/api/bible/translations')
      const translation = (await translations.json()).data?.[0]
      test.skip(!translation, 'no bible translation seeded')

      // song, announcement, passage — all three are listed, and all three can
      // be dragged past one another.
      await request.post(`/api/schedules/${schedule.id}/items`, {
        data: { songId: song.id },
      })
      await request.post(`/api/schedules/${schedule.id}/items`, {
        data: { slideType: 'announcement', slideContent: 'Anunt' },
      })
      const passage = await request.post(
        `/api/schedules/${schedule.id}/items`,
        {
          data: {
            biblePassage: {
              translationId: translation.id,
              translationAbbreviation: translation.abbreviation,
              bookCode: 'JHN',
              bookName: 'Ioan',
              startChapter: 3,
              startVerse: 16,
              endChapter: 3,
              endVerse: 16,
            },
          },
        },
      )
      test.skip(passage.status() !== 201, 'passage could not be created')

      await page.addInitScript((scheduleId: number) => {
        window.localStorage.setItem('song-detail:schedules-open', 'true')
        window.localStorage.setItem(
          'songPage.selectedScheduleId',
          String(scheduleId),
        )
      }, schedule.id)
      await page.setViewportSize({ width: 1400, height: 900 })
      await page.goto(`/songs/${song.id}`)
      await page.waitForLoadState('networkidle')

      const panel = page.getByTestId('schedule-songs-panel')
      await expect(panel).toBeVisible({ timeout: 10000 })

      const songRow = panel.getByTestId('schedule-song-item')
      const verseRow = panel.getByTestId('schedule-versete-tineri-item')
      const announcementRow = panel.getByTestId('schedule-announcement-item')
      await expect(songRow).toHaveCount(1, { timeout: 10000 })
      await expect(verseRow).toHaveCount(1)
      // The announcement is listed too, with a grip of its own.
      await expect(announcementRow).toHaveCount(1)
      await expect(
        announcementRow.getByTestId('schedule-slide-drag-handle'),
      ).toBeVisible()

      // Drag handles are available even though the list mixes both kinds.
      const handle = songRow.first().getByTestId('schedule-song-drag-handle')
      await expect(handle).toBeVisible()

      const from = await handle.boundingBox()
      const to = await verseRow.first().boundingBox()
      if (!from || !to) throw new Error('drag targets not laid out')

      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
      await page.mouse.down()
      await page.mouse.move(
        from.x + from.width / 2,
        from.y + from.height / 2 + 20,
      )
      await page.mouse.move(to.x + to.width / 2, to.y + to.height + 5, {
        steps: 10,
      })
      await page.mouse.up()

      // The song was dropped onto the passage at the end, so it lands last and
      // everything it passed shuffles up.
      await expect
        .poll(
          async () => {
            const res = await request.get(`/api/schedules/${schedule.id}`)
            const { data } = await res.json()
            // A passage is a `versete_tineri` slide now, so the item type
            // alone no longer tells the announcement and the reading apart.
            return data.items.map(
              (i: { itemType: string; slideType: string | null }) =>
                i.slideType ?? i.itemType,
            )
          },
          { timeout: 10000 },
        )
        .toEqual(['announcement', 'versete_tineri', 'song'])
    } finally {
      await request.delete(`/api/schedules/${schedule.id}`).catch(() => {})
      await request.delete(`/api/songs/${song.id}`).catch(() => {})
    }
  })
})

test.describe('Marking a song and adding it to a program from the list', () => {
  test('a song is marked and added to the picked program from the list, twice too, or the picker opens', async ({
    page,
    request,
  }) => {
    await test.step('a song is marked and added to the picked program from the list, or the picker opens', async () => {
      await test.step('the bookmark button marks a song, and pressing it again clears it', async () => {
        const uniq = Date.now()
        const title = `E2E MarkBtn ${uniq}`
        const song = await createSong(request, title)

        const countBookmarks = async () => {
          const res = await request.get('/api/song-bookmarks')
          const { data } = await res.json()
          return data.filter((b: { songId: number }) => b.songId === song.id)
            .length
        }

        try {
          await page.addInitScript(() => {
            window.localStorage.setItem('songs-list:bookmarks-open', 'true')
            window.localStorage.setItem('songList.sortBy', 'newest')
          })
          await page.setViewportSize({ width: 1400, height: 900 })
          await page.goto(`/songs?fromSong=true&q=${encodeURIComponent(title)}`)
          await page.waitForLoadState('networkidle')

          const card = page.getByTestId('song-card').filter({ hasText: title })
          await expect(card).toBeVisible({ timeout: 10000 })

          const mark = card.getByTestId('song-card-bookmark')
          await expect(mark).toBeVisible()
          await expect(mark).toHaveAttribute('aria-pressed', 'false')

          await mark.click()

          // It reached the server...
          await expect.poll(countBookmarks, { timeout: 10000 }).toBe(1)

          // ...the row says so, it shows up in Marcaje, and the song stays in the
          // list it was marked from.
          await expect(mark).toHaveAttribute('aria-pressed', 'true')
          await expect(
            page.getByTestId('bookmark-item').filter({ hasText: title }),
          ).toBeVisible({ timeout: 10000 })
          await expect(card).toBeVisible()

          // A strict toggle: pressing it again clears the mark.
          await mark.click()
          await expect.poll(countBookmarks, { timeout: 10000 }).toBe(0)
          await expect(mark).toHaveAttribute('aria-pressed', 'false')
        } finally {
          const listed = await request.get('/api/song-bookmarks')
          for (const b of (await listed.json()).data) {
            if (b.songId === song.id) {
              await request
                .delete(`/api/song-bookmarks/${b.id}`)
                .catch(() => {})
            }
          }
          await request.delete(`/api/songs/${song.id}`).catch(() => {})
        }
      })
      await test.step('the program button appends the song to the picked program', async () => {
        const uniq = Date.now()
        const title = `E2E ProgBtn ${uniq}`
        const song = await createSong(request, title)
        const schedule = await createSchedule(
          request,
          `E2E ProgBtn Prog ${uniq}`,
        )

        try {
          await page.addInitScript((scheduleId: number) => {
            window.localStorage.setItem('songs-list:schedules-open', 'true')
            window.localStorage.setItem('songList.sortBy', 'newest')
            window.localStorage.setItem(
              'songPage.selectedScheduleId',
              String(scheduleId),
            )
          }, schedule.id)
          await page.setViewportSize({ width: 1400, height: 900 })
          await page.goto(`/songs?fromSong=true&q=${encodeURIComponent(title)}`)
          await page.waitForLoadState('networkidle')

          const card = page.getByTestId('song-card').filter({ hasText: title })
          await expect(card).toBeVisible({ timeout: 10000 })

          await card.getByTestId('song-card-add-to-schedule').click()

          await expect
            .poll(
              async () => {
                const res = await request.get(`/api/schedules/${schedule.id}`)
                const { data } = await res.json()
                return data.items.map((i: { songId: number }) => i.songId)
              },
              { timeout: 10000 },
            )
            .toEqual([song.id])

          // One press, no dialog in the way, and the song stays in the list.
          await expect(
            page.getByTestId('add-song-to-schedule-modal'),
          ).toBeHidden()
          await expect(card).toBeVisible()
        } finally {
          await request.delete(`/api/schedules/${schedule.id}`).catch(() => {})
          await request.delete(`/api/songs/${song.id}`).catch(() => {})
        }
      })
      await test.step('with no program picked the button opens the picker instead of dead-ending', async () => {
        const uniq = Date.now()
        const title = `E2E PickProg ${uniq}`
        const song = await createSong(request, title)

        try {
          // A phone: the Programe panel is desktop-only, so there is nothing on
          // screen that could have picked a program. The button still has to
          // finish the job.
          await page.addInitScript(() => {
            window.localStorage.removeItem('songPage.selectedScheduleId')
            window.localStorage.setItem('songList.sortBy', 'newest')
          })
          await page.setViewportSize({ width: 500, height: 900 })
          await page.goto(`/songs?fromSong=true&q=${encodeURIComponent(title)}`)
          await page.waitForLoadState('networkidle')

          const card = page.getByTestId('song-card').filter({ hasText: title })
          await expect(card).toBeVisible({ timeout: 10000 })
          await expect(page.getByTestId('schedule-songs-panel')).toHaveCount(0)

          await card.getByTestId('song-card-add-to-schedule').click()

          const modal = page.getByTestId('add-song-to-schedule-modal')
          await expect(modal).toBeVisible({ timeout: 10000 })
          await modal.getByTestId('add-song-to-schedule-cancel').click()
          await expect(modal).toBeHidden()
        } finally {
          await request.delete(`/api/songs/${song.id}`).catch(() => {})
        }
      })
    })
    await test.step('a song can be bookmarked and added to a program twice, each copy on its own', async () => {
      await test.step('a song can be bookmarked twice, and each copy is removed on its own', async () => {
        const uniq = Date.now()
        const song = await createSong(request, `E2E Dup Bookmark ${uniq}`)

        try {
          const first = await request.post('/api/song-bookmarks', {
            data: { songId: song.id },
          })
          const second = await request.post('/api/song-bookmarks', {
            data: { songId: song.id },
          })
          expect(first.status()).toBe(201)
          expect(second.status()).toBe(201)

          const firstId = (await first.json()).data.id
          const secondId = (await second.json()).data.id
          // Two distinct rows, not the same one handed back twice.
          expect(secondId).not.toBe(firstId)

          const listed = await request.get('/api/song-bookmarks')
          const mine = (await listed.json()).data.filter(
            (b: { songId: number }) => b.songId === song.id,
          )
          expect(mine).toHaveLength(2)

          // The sung marker belongs to the row, not the song.
          await request.put(`/api/song-bookmarks/${firstId}/sung`, {
            data: { isSung: true },
          })
          const afterSung = await request.get('/api/song-bookmarks')
          const rows = (await afterSung.json()).data.filter(
            (b: { songId: number }) => b.songId === song.id,
          )
          expect(
            rows.find((b: { id: number }) => b.id === firstId)?.isSung,
          ).toBe(true)
          expect(
            rows.find((b: { id: number }) => b.id === secondId)?.isSung,
          ).toBe(false)

          // Deleting one leaves the other.
          await request.delete(`/api/song-bookmarks/${firstId}`)
          const afterDelete = await request.get('/api/song-bookmarks')
          const left = (await afterDelete.json()).data.filter(
            (b: { songId: number }) => b.songId === song.id,
          )
          expect(left).toHaveLength(1)
          expect(left[0].id).toBe(secondId)
        } finally {
          const listed = await request.get('/api/song-bookmarks')
          for (const b of (await listed.json()).data) {
            if (b.songId === song.id) {
              await request
                .delete(`/api/song-bookmarks/${b.id}`)
                .catch(() => {})
            }
          }
          await request.delete(`/api/songs/${song.id}`).catch(() => {})
        }
      })
      await test.step('a song can be added to the same program twice by pressing the button twice', async () => {
        const uniq = Date.now()
        const title = `E2E Dup Prog ${uniq}`
        const song = await createSong(request, title)
        const schedule = await createSchedule(
          request,
          `E2E Dup Prog Sch ${uniq}`,
        )

        try {
          await page.addInitScript((scheduleId: number) => {
            window.localStorage.setItem('songs-list:schedules-open', 'true')
            window.localStorage.setItem(
              'songPage.selectedScheduleId',
              String(scheduleId),
            )
          }, schedule.id)
          await page.setViewportSize({ width: 1400, height: 900 })
          await page.goto(`/songs?fromSong=true&q=${encodeURIComponent(title)}`)
          await page.waitForLoadState('networkidle')

          const card = page.getByTestId('song-card').filter({ hasText: title })
          await expect(card).toBeVisible({ timeout: 10000 })
          const addToProgram = card.getByTestId('song-card-add-to-schedule')

          for (let attempt = 0; attempt < 2; attempt++) {
            await addToProgram.click()

            await expect
              .poll(
                async () => {
                  const res = await request.get(`/api/schedules/${schedule.id}`)
                  const { data } = await res.json()
                  return data.items.length
                },
                { timeout: 10000 },
              )
              .toBe(attempt + 1)
          }

          // Two separate items, both pointing at the same song.
          const res = await request.get(`/api/schedules/${schedule.id}`)
          const items = (await res.json()).data.items
          expect(items.map((i: { songId: number }) => i.songId)).toEqual([
            song.id,
            song.id,
          ])
          expect(items[0].id).not.toBe(items[1].id)
        } finally {
          await request.delete(`/api/schedules/${schedule.id}`).catch(() => {})
          await request.delete(`/api/songs/${song.id}`).catch(() => {})
        }
      })
    })
  })
})
