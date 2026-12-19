import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * The control room on a phone (CH-048): previous, hide and next under the
 * thumb above the tab bar (a phone has no arrow keys), the preview at the
 * top instead of floating in an empty box, and the livestream page in
 * proper Romanian. Its bottom bar is the live row of every other page: the
 * small picture of what is live, then the song's icon, which opens the song.
 */

const PHONE = { width: 390, height: 844 }

const VERSES = [1, 2, 3].map(
  (n) => `<p>Strofa ${n} rândul unu</p><p>rândul doi</p>`,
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

test.describe('The control room on a phone', () => {
  test.describe.configure({ mode: 'serial' })

  let songId: number

  test.beforeEach(async ({ request }) => {
    const song = await request.post('/api/songs', {
      data: {
        title: `E2E Camera de control ${Date.now()}`,
        slides: VERSES.map((content, sortOrder) => ({ content, sortOrder })),
      },
    })
    songId = (await song.json()).data.id
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    await request.delete(`/api/songs/${songId}`).catch(() => {})
  })

  test('what is live is moved on and hidden from the bottom bar', {
    tag: '@smoke',
  }, async ({ page, request }) => {
    await onPhone(page)
    await page.goto('/present')
    const bar = page.getByTestId('control-room-phone-controls')
    await expect(bar).toBeInViewport()
    // Live is one of the tab bar's pages: the tab bar stays under the bar.
    await expect(page.getByTestId('mobile-tab-bar')).toBeInViewport()

    // The preview sits right under the header, not in the middle of the page.
    const preview = await page.getByTestId('control-room-live').boundingBox()
    expect(preview?.y ?? 1000).toBeLessThan(200)

    await page.getByTestId('control-room-phone-next').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(1)
    await page.getByTestId('control-room-phone-next').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(2)
    await page.getByTestId('control-room-phone-prev').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(1)
    await page.getByTestId('control-room-phone-hide').click()
    await expect.poll(() => presentedSlideIndex(request)).toBeNull()
    await expect(page.getByTestId('control-room-live')).toHaveAttribute(
      'data-live',
      'false',
    )
  })

  test('the bottom bar is the live row of every other page', async ({
    page,
  }) => {
    await onPhone(page)
    const bars = [
      { path: '/songs', bar: 'mobile-live-strip', id: 'mobile-live-strip' },
      {
        path: '/present',
        bar: 'control-room-phone-controls',
        id: 'control-room-phone',
      },
    ]
    const layouts: string[][] = []
    for (const { path, bar, id } of bars) {
      await page.goto(path)
      const row = page.getByTestId(bar)
      await expect(row.getByTestId(`${id}-live-thumbnail`)).toBeVisible()
      await expect(row.getByTestId(`${id}-content`)).toBeVisible()
      // The same buttons, in the same order and at the same widths.
      layouts.push(
        await row
          .locator('button')
          .evaluateAll((buttons) =>
            buttons.map(
              (b) =>
                `${(b.getAttribute('data-testid') ?? '').replace(/^.*-(live-thumbnail|content|hide|prev|next)$/, '$1')}:${Math.round(b.getBoundingClientRect().width)}`,
            ),
          ),
      )
    }
    expect(layouts[1]).toEqual(layouts[0])

    // The song's icon opens the song that is live.
    await page.getByTestId('control-room-phone-content').click()
    await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))
  })
})
