import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

/**
 * A slide's right-click menu while presenting: "Present" puts it on the
 * screens, "Edit" opens it in the slide editor dialog. What is typed there
 * saves itself, and a live slide changes on the screens without being
 * presented again. A double-click on a slide shows it too. Without the right
 * to edit songs there is no Edit.
 */

const SLIDES = ['Slide unu', 'Slide doi', 'Slide trei', 'Slide patru']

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
  test('editing the live slide changes it on the screen as it is typed', async ({
    page,
    request,
  }) => {
    const screens = await (await request.get('/api/screens')).json()
    const screenId = (screens.data as Array<{ id: number }>)[0]?.id
    expect(screenId, 'the seeded screen').toBeTruthy()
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

  test('a user who cannot edit songs gets no Edit: one who runs the presentation still presents, one who only views gets no menu', async ({
    browser,
    request,
  }, testInfo) => {
    const song = await createSong(request, `E2E Slide Role ${Date.now()}`)
    // The viewer first: the slide the runner presents must not be live yet.
    for (const role of [
      { permissions: ['songs.view'], canPresent: false },
      {
        permissions: [
          'songs.view',
          'control_room.view',
          'control_room.control',
        ],
        canPresent: true,
      },
    ]) {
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
          // The slide may not go live: longer than presenting takes.
          await page.waitForTimeout(500)
          expect(await liveSlideIndex(request)).not.toBe(3)
        }
      } finally {
        await context.close()
        await request.delete(`/api/users/${userId}`).catch(() => {})
      }
    }
    await cleanUp(request, song.id)
  })
})
