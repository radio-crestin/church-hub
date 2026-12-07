import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

/**
 * A slide's right-click menu while presenting: "Present" puts it on the
 * screens, "Edit" opens it in the slide editor dialog — any slide, also one
 * not shown yet. What is typed there saves itself, the list shows it, and a
 * live slide changes on the screens without being presented again. A
 * double-click on a slide shows it too. The menu opens by a right-click, a
 * long press or the keyboard, on the song page (both layouts) and on a
 * program's slides.
 */

const SLIDES = ['Slide unu', 'Slide doi', 'Slide trei', 'Slide patru']

interface StoredSlide {
  id: number
  content: string
}

async function createSong(request: APIRequestContext, title: string) {
  const response = await request.post('/api/songs', {
    data: {
      title,
      slides: SLIDES.map((content, sortOrder) => ({ content, sortOrder })),
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data as { id: number }
}

async function storedSlides(request: APIRequestContext, songId: number) {
  const response = await request.get(`/api/songs/${songId}`)
  return (await response.json()).data.slides as StoredSlide[]
}

async function historyLength(request: APIRequestContext, songId: number) {
  const response = await request.get(`/api/songs/${songId}/history`)
  expect(response.ok()).toBeTruthy()
  return ((await response.json()).data as unknown[]).length
}

async function liveSlideIndex(request: APIRequestContext) {
  const response = await request.get('/api/presentation/state')
  const { data } = await response.json()
  return data.temporaryContent?.type === 'song'
    ? (data.temporaryContent.data.currentSlideIndex as number)
    : null
}

async function present(
  request: APIRequestContext,
  songId: number,
  slideIndex: number,
) {
  const response = await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex },
  })
  expect(response.ok()).toBeTruthy()
}

async function cleanUp(request: APIRequestContext, songId: number) {
  await request.post('/api/presentation/clear-temporary').catch(() => {})
  await request.delete(`/api/songs/${songId}`).catch(() => {})
}

async function openSong(page: Page, songId: number, layout: string) {
  await page.addInitScript((value) => {
    window.localStorage.setItem('song-editor-layout', value)
  }, layout)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/songs/${songId}`)
  await page.waitForLoadState('networkidle')
}

const slideMenu = (page: Page) => page.getByTestId('slide-context-menu')
const editModal = (page: Page) => page.getByTestId('slide-edit-modal')

/** Opens the slide editor dialog from a slide's right-click menu. */
async function editFromMenu(page: Page, slide: Locator) {
  await slide.click({ button: 'right' })
  await expect(slideMenu(page)).toBeVisible()
  await page.getByTestId('slide-menu-edit').click()
  await expect(editModal(page)).toBeVisible()
}

/** Replaces the text of the slide open in the dialog. */
async function retype(page: Page, text: string) {
  const editable = editModal(page).getByTestId('slide-canvas-editable')
  await expect(editable).toBeFocused()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(text)
}

test.describe('slide right-click menu and editor dialog', () => {
  test('a future slide is edited in the dialog while another is live', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, `E2E Slide Menu ${Date.now()}`)
    try {
      await openSong(page, song.id, 'normal')
      await page.getByTestId('song-slide-0').click()
      await expect.poll(() => liveSlideIndex(request)).toBe(0)
      const historyBefore = await historyLength(request, song.id)

      await editFromMenu(page, page.getByTestId('song-slide-2'))
      await retype(page, 'Strofa nouă')
      // Arrows typed in the dialog move the caret, never the live slide.
      await page.keyboard.press('ArrowLeft')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press(' ')
      await page.keyboard.press('Backspace')
      expect(await liveSlideIndex(request)).toBe(0)

      await page.getByTestId('slide-edit-done').click()
      await expect(editModal(page)).toHaveCount(0)

      await expect(page.getByTestId('song-slide-2')).toContainText(
        'Strofa nouă',
      )
      const slides = await storedSlides(request, song.id)
      expect(slides[2].content).toContain('Strofa nouă')
      expect(slides[0].content).toContain('Slide unu')
      expect(await liveSlideIndex(request)).toBe(0)

      // The edit is in the song's history like any other.
      expect(await historyLength(request, song.id)).toBeGreaterThan(
        historyBefore,
      )
    } finally {
      await cleanUp(request, song.id)
    }
  })

  test('editing the live slide changes it on the screen as it is typed', async ({
    page,
    request,
  }) => {
    const screens = await (await request.get('/api/screens')).json()
    const screenId = (screens.data as Array<{ id: number }>)[0]?.id
    test.skip(!screenId, 'no screens configured')
    const song = await createSong(request, `E2E Slide Live ${Date.now()}`)
    try {
      await openSong(page, song.id, 'normal')
      await present(request, song.id, 1)
      await expect(page.getByTestId('song-slide-1')).toHaveAttribute(
        'aria-current',
        'true',
      )
      const projection = await page.context().newPage()
      await projection.goto(`/screen/${screenId}`)
      await expect(
        projection.getByText('Slide doi').filter({ visible: true }),
      ).toBeVisible({
        timeout: 10000,
      })

      await editFromMenu(page, page.getByTestId('song-slide-1'))
      await retype(page, 'Refren schimbat')
      // Saved and on the screen while the dialog is still open.
      await expect(
        projection.getByText('Refren schimbat').filter({ visible: true }),
      ).toBeVisible({
        timeout: 10000,
      })
      await page.keyboard.press('Escape')
      await expect(editModal(page)).toHaveCount(0)
      expect(await liveSlideIndex(request)).toBe(1)
      await expect(page.getByTestId('song-slide-1')).toContainText(
        'Refren schimbat',
      )
      await projection.close()
    } finally {
      await cleanUp(request, song.id)
    }
  })

  test('a save that fails keeps the dialog open and says so', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, `E2E Slide Error ${Date.now()}`)
    try {
      await openSong(page, song.id, 'normal')
      await page.route('**/api/song-slides', (route) =>
        route.fulfill({ status: 500, json: { error: 'Failed to save slide' } }),
      )
      await editFromMenu(page, page.getByTestId('song-slide-1'))
      await retype(page, 'Nu se salvează')
      await page.getByTestId('slide-edit-done').click()
      await expect(page.getByTestId('slide-edit-error')).toBeVisible()
      await expect(editModal(page)).toBeVisible()

      // Once the server takes it again, trying again saves and closes.
      await page.unroute('**/api/song-slides')
      await page.getByTestId('slide-edit-done').click()
      await expect(editModal(page)).toHaveCount(0)
      expect((await storedSlides(request, song.id))[1].content).toContain(
        'Nu se salvează',
      )
    } finally {
      await cleanUp(request, song.id)
    }
  })

  test('Present in the menu and a double-click show a slide', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, `E2E Slide Present ${Date.now()}`)
    try {
      await openSong(page, song.id, 'normal')
      await page.getByTestId('song-slide-3').click({ button: 'right' })
      await page.getByTestId('slide-menu-present').click()
      await expect.poll(() => liveSlideIndex(request)).toBe(3)
      await expect(slideMenu(page)).toHaveCount(0)

      await page.getByTestId('song-slide-1').dblclick()
      await expect.poll(() => liveSlideIndex(request)).toBe(1)
    } finally {
      await cleanUp(request, song.id)
    }
  })

  test('the keyboard opens the menu and the editor', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, `E2E Slide Keys ${Date.now()}`)
    try {
      await openSong(page, song.id, 'normal')
      await page.getByTestId('song-slide-2').focus()
      await page.keyboard.press('Shift+F10')
      await expect(slideMenu(page)).toBeVisible()
      await expect(page.getByTestId('slide-menu-present')).toBeFocused()
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await expect(editModal(page)).toBeVisible()
      await expect(
        editModal(page).getByTestId('slide-canvas-editable'),
      ).toContainText('Slide trei')
      expect(await liveSlideIndex(request)).toBeNull()
    } finally {
      await cleanUp(request, song.id)
    }
  })

  test('a long press opens the menu on a touch screen', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, `E2E Slide Touch ${Date.now()}`)
    try {
      await openSong(page, song.id, 'normal')
      const row = page.getByTestId('song-slide-2')
      const box = await row.boundingBox()
      if (!box) throw new Error('row has no size')
      const at = { clientX: box.x + 40, clientY: box.y + box.height / 2 }
      await row.dispatchEvent('pointerdown', {
        pointerType: 'touch',
        isPrimary: true,
        pointerId: 7,
        button: 0,
        ...at,
      })
      await expect(slideMenu(page)).toBeVisible({ timeout: 2000 })
      await row.dispatchEvent('pointerup', { pointerType: 'touch', ...at })
      // The finger lifting does not also show the slide.
      await row.dispatchEvent('click')
      expect(await liveSlideIndex(request)).toBeNull()
      await page.getByTestId('slide-menu-edit').click()
      await expect(editModal(page)).toBeVisible()
    } finally {
      await cleanUp(request, song.id)
    }
  })

  test('the PowerPoint filmstrip: menu, editor and double-click', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, `E2E Slide Stage ${Date.now()}`)
    try {
      await openSong(page, song.id, 'powerpoint')
      const thumbs = page.getByTestId('stage-thumbnail')
      await expect(thumbs).toHaveCount(SLIDES.length, { timeout: 10000 })

      await thumbs.nth(2).dblclick()
      await expect.poll(() => liveSlideIndex(request)).toBe(2)

      await editFromMenu(page, thumbs.nth(3))
      await retype(page, 'Ultimul slide')
      await page.getByTestId('slide-edit-done').click()
      await expect(editModal(page)).toHaveCount(0)
      await expect
        .poll(async () => (await storedSlides(request, song.id))[3].content)
        .toContain('Ultimul slide')
      expect(await liveSlideIndex(request)).toBe(2)

      // The board takes the dialog's save: selecting the slide shows it.
      await thumbs.nth(3).click()
      await expect(page.locator('[data-editing]')).toContainText(
        'Ultimul slide',
      )

      await thumbs.nth(0).click({ button: 'right' })
      await page.getByTestId('slide-menu-present').click()
      await expect.poll(() => liveSlideIndex(request)).toBe(0)
    } finally {
      await cleanUp(request, song.id)
    }
  })

  test("a program's slides: menu, editor and double-click", async ({
    page,
    request,
  }) => {
    const uniq = Date.now()
    const song = await createSong(request, `E2E Slide Program ${uniq}`)
    const created = await request.post('/api/schedules', {
      data: { title: `E2E Slide Program ${uniq}` },
    })
    const scheduleId: number = (await created.json()).data.id
    try {
      const item = await request.post(`/api/schedules/${scheduleId}/items`, {
        data: { songId: song.id },
      })
      expect(item.status()).toBe(201)

      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(`/schedules/${scheduleId}`)
      await page.waitForLoadState('networkidle')
      const row = (step: number) =>
        page.getByTestId(`schedule-sub-item-${step}`)
      if (!(await row(0).isVisible())) {
        await page.getByText(`E2E Slide Program ${uniq}`).last().click()
      }
      await expect(row(0)).toBeVisible()

      await row(2).dblclick()
      await expect.poll(() => liveSlideIndex(request)).toBe(2)

      await row(1).click({ button: 'right' })
      await page.getByTestId('slide-menu-present').click()
      await expect.poll(() => liveSlideIndex(request)).toBe(1)

      await editFromMenu(page, row(3))
      await retype(page, 'Din program')
      await page.getByTestId('slide-edit-done').click()
      await expect(editModal(page)).toHaveCount(0)
      await expect(row(3)).toContainText('Din program')
      expect(await liveSlideIndex(request)).toBe(1)
    } finally {
      await request.delete(`/api/schedules/${scheduleId}`).catch(() => {})
      await cleanUp(request, song.id)
    }
  })

  for (const role of [
    {
      name: 'runs the presentation',
      permissions: ['songs.view', 'control_room.view', 'control_room.control'],
      canPresent: true,
    },
    {
      name: 'only views songs',
      permissions: ['songs.view'],
      canPresent: false,
    },
  ]) {
    test(`a user who ${role.name} but cannot edit songs gets no Edit`, async ({
      browser,
      request,
    }, testInfo) => {
      const song = await createSong(request, `E2E Slide Role ${Date.now()}`)
      const created = await request.post('/api/users', {
        data: {
          name: `E2E Slide Role ${Date.now()}`,
          permissions: role.permissions,
        },
      })
      const userId = (await created.json()).data.user.id as number
      const context = await browser.newContext({
        baseURL: testInfo.project.use.baseURL as string,
        storageState: { cookies: [], origins: [] },
      })
      const page = await context.newPage()
      try {
        const signedIn = await page.request.post('/api/auth/login', {
          data: { userId },
        })
        expect(signedIn.ok()).toBeTruthy()
        await openSong(page, song.id, 'normal')
        const row = page.getByTestId('song-slide-2')
        await expect(row).toBeVisible({ timeout: 10000 })

        await row.click({ button: 'right' })
        if (role.canPresent) {
          await expect(slideMenu(page)).toBeVisible()
          await expect(page.getByTestId('slide-menu-present')).toBeVisible()
          await expect(page.getByTestId('slide-menu-edit')).toHaveCount(0)
          await page.keyboard.press('Escape')
          await expect(slideMenu(page)).toHaveCount(0)
        } else {
          // Nothing it could do: no menu at all.
          await expect(slideMenu(page)).toHaveCount(0)
        }
        await page.getByTestId('song-slide-3').dblclick()
        if (role.canPresent) {
          await expect.poll(() => liveSlideIndex(request)).toBe(3)
        } else {
          await page.waitForTimeout(500)
          expect(await liveSlideIndex(request)).not.toBe(3)
        }
      } finally {
        await context.close()
        await request.delete(`/api/users/${userId}`).catch(() => {})
        await cleanUp(request, song.id)
      }
    })
  }
})
