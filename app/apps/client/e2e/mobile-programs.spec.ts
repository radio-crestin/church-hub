import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * A program on a phone (CH-047): no preview, the shared bottom bar with
 * previous / hide / next under the thumb and a small picture of what is live
 * that opens the control room, the program's whole name
 * in the header with loading, saving and deleting in its menu, and song
 * titles readable in the list.
 */

const PHONE = { width: 390, height: 844 }
const SONG_TITLE = 'Cântare de laudă pentru dimineața de duminică E2E'

const VERSES = [1, 2, 3, 4].map(
  (n) =>
    `<p>Strofa ${n} rândul unu</p><p>rândul doi</p><p>rândul trei</p><p>rândul patru</p><p>rândul cinci</p><p>rândul șase</p>`,
)

async function onPhone(page: Page) {
  await page.setViewportSize(PHONE)
  await page.addInitScript(() => {
    window.localStorage.setItem('church-hub-language', 'ro')
  })
}

async function presentedSlideIndex(request: APIRequestContext) {
  const state = (await (await request.get('/api/presentation/state')).json())
    .data
  return state.isHidden ? null : state.temporaryContent?.data?.currentSlideIndex
}

test.describe('A program on a phone', () => {
  test.describe.configure({ mode: 'serial' })

  let songId: number
  let scheduleId: number
  const programTitle = `Duminică dimineața, serviciul de închinare ${Date.now()}`

  test.beforeEach(async ({ request }) => {
    const song = await request.post('/api/songs', {
      data: {
        title: `${SONG_TITLE} ${Date.now()}`,
        slides: VERSES.map((content, sortOrder) => ({ content, sortOrder })),
      },
    })
    expect(song.status()).toBe(201)
    songId = (await song.json()).data.id
    const schedule = await request.post('/api/schedules', {
      data: {
        title: programTitle,
        date: new Date().toISOString().slice(0, 10),
      },
    })
    scheduleId = (await schedule.json()).data.id
    await request.post(`/api/schedules/${scheduleId}/items`, {
      data: { songId },
    })
    await request.post(`/api/schedules/${scheduleId}/items`, {
      data: { slideType: 'announcement', slideContent: 'Anunț E2E' },
    })
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    await request.delete(`/api/schedules/${scheduleId}`).catch(() => {})
    await request.delete(`/api/songs/${songId}`).catch(() => {})
  })

  test('no preview: the bottom bar walks the program, with a small picture of what is live', async ({
    page,
    request,
  }) => {
    await onPhone(page)
    await page.goto(`/schedules/${scheduleId}`)
    const bar = page.getByTestId('schedule-phone-controls')
    await expect(bar).toBeInViewport()
    // The same bar as the song and Bible pages, the tab bar under it.
    await expect(page.getByTestId('mobile-tab-bar')).toBeInViewport()
    await expect(page.getByTestId('schedule-phone-stage')).toHaveCount(0)
    await expect(page.getByTestId('live-preview')).toHaveCount(0)
    // Nothing live: no picture; next starts the program.
    await expect(page.getByTestId('schedule-phone-live-thumbnail')).toHaveCount(
      0,
    )

    const item = page.getByTestId('schedule-item').first()
    await item.getByText(SONG_TITLE).click()
    await item.getByText('Strofa 1 rândul unu').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(0)
    const thumbnail = page.getByTestId('schedule-phone-live-thumbnail')
    await expect(thumbnail).toBeVisible()
    await expect(thumbnail).toHaveAccessibleName('Deschide proiecția')

    // The page's scrolling area ends above the bar.
    const barTop = (await bar.boundingBox())?.y ?? 0
    const scrollBottom = await page
      .locator('[data-page-scroll]')
      .evaluate((area) => area.getBoundingClientRect().bottom)
    expect(scrollBottom).toBeLessThanOrEqual(barTop + 1)

    await page.getByTestId('schedule-phone-next').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(1)
    await page.getByTestId('schedule-phone-prev').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(0)
    await expect(page).toHaveURL(new RegExp(`/schedules/${scheduleId}`))

    await thumbnail.click()
    await expect(page).toHaveURL(/\/present/)
    await page.goBack()
    await page.getByTestId('schedule-phone-hide').click()
    await expect.poll(() => presentedSlideIndex(request)).toBeNull()
    await expect(page.getByTestId('schedule-phone-live-thumbnail')).toHaveCount(
      0,
    )
  })

  test("the presentation's name takes the room left in the header; Run, file and delete actions are in the menu", async ({
    page,
  }) => {
    await onPhone(page)
    await page.goto(`/schedules/${scheduleId}`)
    const title = page.getByTestId('schedule-title-edit')
    await expect(title).toBeVisible()
    // The name takes all the room the bar leaves it after the menu button
    // and the way back: no row of buttons sits beside it, only the ⋯ menu.
    const titleBox = await title.boundingBox()
    const menuBox = await page
      .getByTestId('schedule-presenter-actions-menu')
      .boundingBox()
    expect((titleBox?.x ?? 0) + (titleBox?.width ?? 0)).toBeGreaterThan(
      (menuBox?.x ?? 0) - 24,
    )

    await expect(page.getByTestId('schedule-run-button')).toHaveCount(0)
    await page.getByTestId('schedule-presenter-actions-menu').click()
    await expect(page.getByTestId('schedule-run-action')).toBeVisible()
    await expect(
      page.getByTestId('schedule-load-from-file-action'),
    ).toBeVisible()
    await expect(page.getByTestId('schedule-save-to-file-action')).toBeVisible()
    await page.getByTestId('schedule-delete-action').click()
    await expect(page.getByRole('dialog')).toBeVisible()
  })

  test('a long song title is readable in the program, and its key is set from the row menu', async ({
    page,
  }) => {
    await onPhone(page)
    await page.goto(`/schedules/${scheduleId}`)
    const item = page.getByTestId('schedule-item').first()
    const title = item.getByText(SONG_TITLE)
    await expect(title).toBeVisible()
    // On two lines rather than cut short after a few letters.
    expect(
      await title.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true)
    await expect(item.getByTestId('schedule-item-key-line')).toBeHidden()

    await item.getByTestId('schedule-item-options').click()
    await expect(page.getByRole('button', { name: /gama|key/i })).toBeVisible()
  })

  test('a desktop keeps its columns and its file actions, with no phone bar', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 1000 })
    await page.goto(`/schedules/${scheduleId}`)
    await expect(page.getByTestId('workspace-panel-preview')).toBeVisible()
    await expect(page.getByTestId('schedule-phone-controls')).toHaveCount(0)
    await expect(page.getByTestId('schedule-run-button')).toBeVisible()
    // Saving to a file lives in the program's menu on every screen size.
    await page.getByTestId('schedule-presenter-actions-menu').click()
    await expect(page.getByTestId('schedule-save-to-file-action')).toBeVisible()
    await expect(page.getByTestId('schedule-run-action')).toHaveCount(0)
  })
})
