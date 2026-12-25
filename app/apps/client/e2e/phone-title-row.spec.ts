import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { contrastRatio } from './helpers/contrast'

/**
 * On a phone the song and the Bible keep their title on one line (CH-317): the
 * menu, a Back chevron, the title (cut short with an ellipsis), then the
 * page's actions, in both themes, at 390 and 360 px. Back goes where the user
 * came from (the list, a search, another page), and with nothing before it
 * (a link opened from outside) to the page's parent: the songs list, the book.
 * A page with no header of its own keeps the menu button clear of its title:
 * the editors draw it at their title row's start, any other page gets it on a
 * row of its own.
 */

const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]
const THEMES = ['light', 'dark'] as const
const LONG_TITLE =
  'Cât de mare ești Tu, Doamne, Creatorul cerului și al pământului'

async function createSong(request: APIRequestContext, title: string) {
  const response = await request.post('/api/songs', {
    data: {
      title,
      keyLine: 'Sol major',
      slides: [{ content: '<p>Strofa întâi</p>', sortOrder: 0 }],
    },
  })
  expect(response.status()).toBe(201)
  return ((await response.json()).data as { id: number }).id
}

async function inTheme(page: Page, theme: (typeof THEMES)[number]) {
  await page.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
  )
  await page.addInitScript((t) => {
    localStorage.setItem('church-hub-theme', t)
    localStorage.setItem('church-hub-theme-preference', t)
  }, theme)
}

async function openGenesisOne(page: Page) {
  await page.goto('/bible')
  await page.getByRole('button', { name: 'Geneza', exact: true }).click()
  await page.getByRole('button', { name: '1', exact: true }).first().click()
  await expect(page.getByTestId('page-title')).toHaveText('Geneza 1')
}

/** The vertical middle of an element. */
async function middleOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).first().boundingBox()
  return (box?.y ?? 0) + (box?.height ?? 0) / 2
}

/**
 * One line: Back, the title and every action share the title's middle, the
 * header is one row high, and nothing reaches past the screen's edge.
 */
async function expectOneLine(page: Page, back: string, width: number) {
  const title = page.getByTestId('page-title')
  const titleMiddle = await middleOf(page, 'page-title')
  const header = await page.getByTestId('page-header').boundingBox()
  expect(header?.height ?? 0).toBeLessThanOrEqual(60)
  const controls = [
    'phone-menu-button',
    back,
    ...(await page
      .getByTestId('page-header-actions')
      .locator('button:visible')
      .evaluateAll((buttons) =>
        buttons.map((b) => b.getAttribute('data-testid') ?? ''),
      )),
  ].filter(Boolean)
  expect(controls.length).toBeGreaterThan(3)
  for (const id of controls) {
    const box = await page.getByTestId(id).first().boundingBox()
    expect(box, id).not.toBeNull()
    expect(box?.height ?? 0, id).toBeGreaterThanOrEqual(44)
    expect(box?.width ?? 0, id).toBeGreaterThanOrEqual(44)
    expect((box?.x ?? 0) + (box?.width ?? 0), id).toBeLessThanOrEqual(width)
    expect(Math.abs((await middleOf(page, id)) - titleMiddle), id).toBeLessThan(
      12,
    )
  }
  const backBox = await page.getByTestId(back).boundingBox()
  const titleBox = await title.boundingBox()
  expect(titleBox?.x ?? 0).toBeGreaterThan(
    (backBox?.x ?? 0) + (backBox?.width ?? 0) - 1,
  )
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(width)
  await expect(title).toHaveCSS('white-space', 'nowrap')
  await expect(title).toHaveCSS('text-overflow', 'ellipsis')
}

/** Text 4.5:1 and the Back chevron 3:1 against the header's background. */
async function expectContrast(page: Page, back: string) {
  const background = await page
    .getByTestId('page-header')
    .evaluate((el) => getComputedStyle(el).backgroundColor)
  const colour = (testId: string) =>
    page.getByTestId(testId).evaluate((el) => getComputedStyle(el).color)
  expect(
    contrastRatio(await colour('page-title'), background),
  ).toBeGreaterThanOrEqual(4.5)
  expect(contrastRatio(await colour(back), background)).toBeGreaterThanOrEqual(
    3,
  )
}

test.describe('The title line on a phone', () => {
  let songId: number

  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'ro')
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    songId = await createSong(request, `${LONG_TITLE} ${Date.now()}`)
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    await request.delete(`/api/songs/${songId}`).catch(() => {})
  })

  for (const theme of THEMES) {
    for (const phone of PHONES) {
      test(`${theme}, ${phone.width} px: the song and the Bible keep Back, the title and the actions on one line`, async ({
        page,
      }) => {
        await inTheme(page, theme)
        await page.setViewportSize(phone)

        await page.goto(`/songs/${songId}`)
        await expect(page.getByTestId('song-back')).toBeVisible({
          timeout: 15000,
        })
        await expectOneLine(page, 'song-back', phone.width)
        await expectContrast(page, 'song-back')
        await expect(page.getByTestId('song-back')).toHaveAccessibleName(
          'Înapoi la Cântări',
        )
        // The long title is cut short, its facts (the key) under it.
        const title = page.getByTestId('page-title')
        expect(
          await title.evaluate((el) => el.scrollWidth > el.clientWidth),
        ).toBe(true)
        const meta = page.getByTestId('page-header-meta')
        await expect(meta.getByTestId('song-key-button')).toHaveText(
          'Sol major',
        )
        expect(await middleOf(page, 'page-header-meta')).toBeGreaterThan(
          await middleOf(page, 'page-title'),
        )
        // No keycap on a phone.
        await expect(
          page.getByTestId('song-back').getByText('Esc'),
        ).toHaveCount(0)

        await openGenesisOne(page)
        await expect(page.getByTestId('bible-back')).toBeVisible()
        await expectOneLine(page, 'bible-back', phone.width)
        await expectContrast(page, 'bible-back')
        await expect(
          page.getByTestId('bible-back').getByText('Esc'),
        ).toHaveCount(0)
      })
    }
  }

  test('a song goes back where it was opened from, else to the songs list', async ({
    page,
    request,
  }) => {
    await page.setViewportSize(PHONES[1])
    const title = `Doamne, ${Date.now()} ${LONG_TITLE}`
    const searched = await createSong(request, title)
    try {
      await test.step('from the list, searched: back to the same search', async () => {
        const query = title.split(' ').slice(0, 2).join(' ')
        await page.goto(`/songs?q=${encodeURIComponent(query)}`)
        await page.getByText(title).first().click()
        await expect(page).toHaveURL(new RegExp(`/songs/${searched}`))
        await page.getByTestId('song-back').click()
        await expect(page).toHaveURL(/\/songs\/?\?/)
        expect(new URL(page.url()).searchParams.get('q')).toBe(query)
        await expect(page.getByText(title).first()).toBeVisible()
      })
      await test.step('from the Bible, through what is live: back to the Bible', async () => {
        await request.post('/api/presentation/temporary-song', {
          data: { songId, slideIndex: 0 },
        })
        await openGenesisOne(page)
        await page.getByTestId('bible-phone-content').click()
        await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))
        await page.getByTestId('song-back').click()
        await expect(page.getByTestId('page-title')).toHaveText('Geneza 1')
      })
      await test.step('opened from a link: back to the songs list', async () => {
        await page.goto(`/songs/${songId}`)
        await page.getByTestId('song-back').click()
        await expect(page).toHaveURL(/\/songs\/?(\?|$)/)
        await expect(page.getByTestId('song-back')).toHaveCount(0)
      })
    } finally {
      await request.delete(`/api/songs/${searched}`).catch(() => {})
    }
  })

  test('the Bible goes back where it was opened from, else to the book', async ({
    page,
    request,
  }) => {
    await page.setViewportSize(PHONES[0])
    await test.step('from a song, through what is live: back to the song', async () => {
      await openGenesisOne(page)
      await page
        .getByTestId('bible-verses-scroll')
        .getByText('La început')
        .click()
      await page.goto(`/songs/${songId}`)
      await expect(page.getByTestId('song-back')).toBeVisible({
        timeout: 15000,
      })
      await page.getByTestId('song-phone-content').click()
      await expect(page.getByTestId('page-title')).toHaveText('Geneza 1')
      await page.getByTestId('bible-back').click()
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))
    })
    await test.step('opened from a link: back to the book', async () => {
      await request.post('/api/presentation/clear-temporary')
      await page.evaluate(() =>
        localStorage.removeItem('church-hub-last-visited'),
      )
      await openGenesisOne(page)
      const url = page.url()
      await page.goto(url)
      await expect(page.getByTestId('page-title')).toHaveText('Geneza 1')
      await page.getByTestId('bible-back').click()
      await expect(page.getByTestId('page-title')).toHaveText('Geneza')
    })
  })
})

/** Whether two elements' boxes share any pixel. */
async function overlaps(page: Page, a: string, b: string) {
  const [boxA, boxB] = await Promise.all([
    page.getByTestId(a).first().boundingBox(),
    page.getByTestId(b).first().boundingBox(),
  ])
  if (!boxA || !boxB) throw new Error(`${a} or ${b} is not on screen`)
  return (
    boxA.x < boxB.x + boxB.width &&
    boxB.x < boxA.x + boxA.width &&
    boxA.y < boxB.y + boxB.height &&
    boxB.y < boxA.y + boxA.height
  )
}

/** The one menu button, beside the title on its line, never over it. */
async function expectMenuBesideTitle(page: Page, title: string) {
  const menu = page.locator('[data-testid=phone-menu-button]:visible')
  await expect(menu).toHaveCount(1)
  const box = await menu.boundingBox()
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44)
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
  expect(await overlaps(page, 'phone-menu-button', title)).toBe(false)
  const titleBox = await page.getByTestId(title).boundingBox()
  expect(titleBox?.x ?? 0).toBeGreaterThanOrEqual(
    (box?.x ?? 0) + (box?.width ?? 0),
  )
  expect(
    Math.abs(
      (await middleOf(page, 'phone-menu-button')) -
        (await middleOf(page, title)),
    ),
  ).toBeLessThan(12)
}

test.describe('Pages without a header, on a phone', () => {
  for (const theme of THEMES) {
    test(`${theme}: the menu button never covers the editors' titles or a bare page`, async ({
      page,
      request,
    }) => {
      await inTheme(page, theme)
      await page.setViewportSize(PHONES[0])
      const songId = await createSong(request, `${LONG_TITLE} ${Date.now()}`)
      const schedule = await request.post('/api/schedules', {
        data: { title: `E2E Phone deck ${Date.now()}` },
      })
      const scheduleId = (await schedule.json()).data.id as number
      const item = await request.post(`/api/schedules/${scheduleId}/items`, {
        data: {
          slides: {
            slides: [
              {
                id: 'first',
                kind: 'title',
                elements: [
                  {
                    id: 'title',
                    type: 'text',
                    x: 160,
                    y: 390,
                    w: 1600,
                    h: 300,
                    html: '<p>Bun venit</p>',
                    fontSize: 88,
                  },
                ],
              },
            ],
          },
        },
      })
      expect(item.status()).toBe(201)
      const itemId = (await item.json()).data.id as number
      try {
        await test.step('the song editor, new and editing', async () => {
          await page.goto('/songs/new')
          await expect(page.getByTestId('song-editor-title')).toBeVisible({
            timeout: 15000,
          })
          await expectMenuBesideTitle(page, 'song-editor-title')
          await page.goto(`/songs/${songId}?edit=text`)
          await expect(page.getByTestId('song-editor-title')).toContainText(
            'Cât de mare',
          )
          await expectMenuBesideTitle(page, 'song-editor-title')
        })
        await test.step('the slides editor', async () => {
          await page.goto(`/schedules/${scheduleId}/slides/${itemId}`)
          await expect(page.getByTestId('deck-editor-back')).toBeVisible({
            timeout: 15000,
          })
          await expectMenuBesideTitle(page, 'deck-editor-back')
        })
        await test.step('a page with no title row: the button above it', async () => {
          await page.goto('/no-such-page')
          await expect(page.getByTestId('page-not-found')).toBeVisible()
          await expect(
            page.locator('[data-testid=phone-menu-button]:visible'),
          ).toHaveCount(1)
          expect(
            await overlaps(page, 'phone-menu-button', 'page-not-found'),
          ).toBe(false)
        })
      } finally {
        await request.delete(`/api/songs/${songId}`).catch(() => {})
        await request.delete(`/api/schedules/${scheduleId}`).catch(() => {})
      }
    })
  }
})
