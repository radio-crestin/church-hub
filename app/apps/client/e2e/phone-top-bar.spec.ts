import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { contrastRatio } from './helpers/contrast'

/**
 * On a phone every page has the same top bar (CH-398): one line above what
 * scrolls, with the menu (or Back, on a page inside another), the title cut
 * short with an ellipsis, then the page's buttons, each 44px to a finger and
 * the blue one last. It keeps clear of the phone's camera and clock, in both
 * themes and languages, on small and large phones. Songs has Download songs
 * and Add in it. Back goes where the user came from (the list, a search,
 * another page), and with nothing before it (a link opened from outside) to
 * the page's parent: the songs list, the book. A computer keeps its layout.
 */

const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]
const THEMES = ['light', 'dark'] as const
const LONG_TITLE =
  'Cât de mare ești Tu, Doamne, Creatorul cerului și al pământului'

const TITLE_SLIDE = {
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
}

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
 * What must hold of the bar on any page, measured in one go: what is wrong
 * with it, nothing when it is right. A button may be drawn smaller than 44px
 * as long as it takes taps 44px around its middle.
 */
function barFaults(page: Page) {
  return page.evaluate(() => {
    const faults: string[] = []
    const bars = [
      ...document.querySelectorAll<HTMLElement>('[data-testid=page-header]'),
    ].filter((bar) => bar.offsetHeight > 0)
    const bar = bars[0]
    if (bars.length !== 1) return [`${bars.length} bars`]
    if (!bar.closest('[data-phone-top-bar]')) faults.push('not in its slot')
    const box = bar.getBoundingClientRect()
    if (box.top !== 0) faults.push(`starts at ${box.top}`)
    if (box.height !== 56) faults.push(`${box.height}px high`)
    if (box.left !== 0 || box.right !== innerWidth)
      faults.push('not full width')

    const title = bar.querySelector<HTMLElement>('[data-testid=page-title]')
    if (!title?.textContent?.trim()) return [...faults, 'no title']
    if (title.offsetHeight > 24) faults.push('the title wraps')

    const actions = bar.querySelector('[data-testid=page-header-actions]')
    const lead = bar.querySelector('button, a[href]')
    if (!lead || lead.compareDocumentPosition(title) !== 4) {
      faults.push('no menu or Back before the title')
    }
    // Room for one more icon, the church computer's when it is off (CH-403),
    // with the title still readable.
    const room = title.parentElement?.getBoundingClientRect().width ?? 0
    if (room < 44 + 90) faults.push(`${room}px left for the title`)
    const inActions = [...(actions?.querySelectorAll('button, a[href]') ?? [])]
      .filter((el) => (el as HTMLElement).offsetHeight > 0)
      .sort((x, y) => x.getBoundingClientRect().x - y.getBoundingClientRect().x)
    if (inActions.length > 3) faults.push(`${inActions.length} actions`)
    let edge = title.getBoundingClientRect().right
    for (const el of [lead, ...inActions]) {
      if (!el) continue
      const name = el.getAttribute('aria-label') ?? el.textContent ?? '?'
      if (!name.trim()) faults.push('a button without a name')
      const at = el.getBoundingClientRect()
      const middle = [at.x + at.width / 2, at.y + at.height / 2] as const
      if (Math.abs(middle[1] - 28) > 1) faults.push(`${name}: off the line`)
      if (at.left < 0 || at.right > innerWidth) faults.push(`${name}: cut off`)
      if (el !== lead) {
        if (at.left < edge - 1) faults.push(`${name}: over what is before it`)
        edge = at.right
      }
      for (const [dx, dy] of [
        [-21, 0],
        [21, 0],
        [0, -21],
        [0, 21],
      ]) {
        const hit = document.elementFromPoint(middle[0] + dx, middle[1] + dy)
        if (!hit || !el.contains(hit)) {
          faults.push(`${name}: a tap ${dx},${dy} from its middle misses it`)
        }
      }
    }
    if (document.documentElement.scrollWidth > innerWidth) {
      faults.push('the page is wider than the screen')
    }
    return faults
  })
}

/** The page's bar is right, and stays where it is while the page scrolls. */
async function expectBar(page: Page, where: string) {
  await expect(page.getByTestId('page-title').first(), where).toBeVisible({
    timeout: 15000,
  })
  await expect.poll(() => barFaults(page), { message: where }).toEqual([])
  await page.locator('[data-page-scroll]').evaluate((area) => {
    area.scrollTop = area.scrollHeight
  })
  expect(await barFaults(page), `${where}, scrolled`).toEqual([])
}

/** Text 4.5:1 and the Back chevron 3:1 against the bar's background. */
async function expectContrast(page: Page, back: string) {
  const background = await page
    .locator('[data-phone-top-bar]')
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

test.describe('A song’s and a chapter’s bar on a phone', () => {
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
      test(`${theme}, ${phone.width} px: the song and the Bible keep Back, a long title and the actions on one line`, async ({
        page,
      }) => {
        await inTheme(page, theme)
        await page.setViewportSize(phone)

        await page.goto(`/songs/${songId}`)
        await expect(page.getByTestId('song-back')).toBeVisible({
          timeout: 15000,
        })
        await expectBar(page, 'the song')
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
        await expectBar(page, 'the chapter')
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

const LARGE_PHONE = { width: 430, height: 932 }
const LOOKS = [
  { theme: 'light', language: 'ro', phone: PHONES[1] },
  { theme: 'dark', language: 'en', phone: LARGE_PHONE },
] as const

/** Pages of the app's menu, and where each of their own pages leads. */
const PAGES = {
  'songs, the Bible and programs': [
    '/songs',
    '/songs/new',
    '/songs/discover',
    '/bible',
    '/schedules',
    '/schedules/new',
    '/song-key',
    '/gallery',
    '/music',
  ],
  'the service': [
    '/present',
    '/chat',
    '/livestream',
    '/live-translation',
    '/notifications',
    '/dashboard',
    '/admin',
    '/no-such-page',
  ],
  'the mixer': [
    '/mixing',
    '/mixing?view=agents',
    '/mixing?view=rooms',
    '/mixing?view=recordings',
    '/settings/mixing/devices',
  ],
  settings: [
    '/settings',
    '/settings/appearance',
    '/settings/songs',
    '/settings/songs/get-songs',
    '/settings/bible/translations',
    '/settings/screens',
    '/settings/themes',
    '/settings/livestream',
    '/settings/livestream/scenes',
    '/settings/webhooks',
    '/settings/mixing/analysis',
    '/settings/backup',
  ],
}

test.describe('Every page’s bar on a phone', () => {
  for (const { theme, language, phone } of LOOKS) {
    for (const [group, paths] of Object.entries(PAGES)) {
      test(`${group}: ${phone.width} px, ${theme}, ${language}`, async ({
        page,
      }) => {
        test.setTimeout(90_000)
        await setAppLanguage(page, language)
        await inTheme(page, theme)
        await page.setViewportSize(phone)
        for (const path of paths) {
          await test.step(path, async () => {
            await page.goto(path)
            await expectBar(page, path)
          })
        }
      })
    }
  }

  test('it keeps clear of the camera and the clock', async ({ page }) => {
    await page.setViewportSize(PHONES[0])
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {
      insets: { top: 47, bottom: 34 },
    })
    await page.goto('/songs')
    const bar = page.getByTestId('page-header')
    await expect(bar).toBeVisible({ timeout: 15000 })
    await expect.poll(async () => (await bar.boundingBox())?.y).toBe(47)
    // The strip behind the clock is the bar's own.
    const slot = page.locator('[data-phone-top-bar]')
    expect((await slot.boundingBox())?.y).toBe(0)
  })

  test('Songs has Download songs and Add in it, the rest under ⋯', {
    tag: '@smoke',
  }, async ({ page }) => {
    await setAppLanguage(page, 'ro')
    await page.setViewportSize(PHONES[1])
    await page.goto('/songs')
    const actions = page.getByTestId('page-header-actions')
    await expect(actions.getByTestId('songs-discover')).toBeInViewport()

    await actions.getByTestId('songs-actions-menu').click()
    await page.getByTestId('songs-settings').click()
    await expect(page).toHaveURL(/\/settings\/songs/)

    await page.goto('/songs')
    await actions.getByTestId('songs-discover').click()
    await expect(page).toHaveURL(/\/songs\/discover/)
    await page.goto('/songs')
    await actions.getByTestId('songs-add').click()
    await expect(page).toHaveURL(/\/songs\/new/)
  })

  test('the editors: X or Back, the name and Save in the bar', async ({
    page,
    request,
  }) => {
    await page.setViewportSize(PHONES[0])
    const songId = await createSong(request, `${LONG_TITLE} ${Date.now()}`)
    const schedule = await request.post('/api/schedules', {
      data: { title: `E2E Phone deck ${Date.now()}` },
    })
    const scheduleId = (await schedule.json()).data.id as number
    const item = await request.post(`/api/schedules/${scheduleId}/items`, {
      data: { slides: { slides: [TITLE_SLIDE] } },
    })
    expect(item.status()).toBe(201)
    const itemId = (await item.json()).data.id as number
    try {
      await test.step('a song: X leaves it as it was, Delete is under ⋯', async () => {
        await page.goto(`/songs/${songId}`)
        await page.getByTestId('song-edit').click({ timeout: 15000 })
        await expect(page.getByTestId('page-title')).toContainText(
          'Cât de mare',
        )
        await expectBar(page, 'the song editor')
        await expect(page.getByTestId('song-editor-save')).toBeEnabled()
        await page.getByTestId('song-editor-actions-menu').click()
        await expect(page.getByTestId('song-editor-delete')).toBeVisible()
        await page.keyboard.press('Escape')
        await page.getByTestId('song-editor-cancel').click()
        await expect(page.getByTestId('song-back')).toBeVisible()
      })
      await test.step('a presentation, and its slides', async () => {
        await page.goto(`/schedules/${scheduleId}`)
        await expect(page.getByTestId('page-title')).toContainText(
          'E2E Phone deck',
        )
        await expectBar(page, 'the presentation')
        await page.goto(`/schedules/${scheduleId}/slides/${itemId}`)
        await expect(page.getByTestId('deck-editor-back')).toBeVisible({
          timeout: 15000,
        })
        await expectBar(page, 'the slides editor')
      })
      await test.step('a theme, over the whole window', async () => {
        await page.goto('/settings/themes')
        const card = page.getByTestId('template-card').first()
        await card
          .getByRole('button', { name: /^(Edit|Editează)/ })
          .last()
          .click()
        await expect(page.getByTestId('screen-editor-save')).toBeVisible()
        expect(await barFaults(page)).toEqual([])
        await page.getByTestId('screen-editor-close').click()
        await expectBar(page, 'the themes')
      })
    } finally {
      await request.delete(`/api/songs/${songId}`).catch(() => {})
      await request.delete(`/api/schedules/${scheduleId}`).catch(() => {})
    }
  })

  test('a computer keeps its header in the page', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/songs')
    await expect(page.getByTestId('page-header')).toBeVisible({
      timeout: 15000,
    })
    await expect(page.locator('[data-phone-top-bar]')).toHaveCount(0)
    await expect(page.getByTestId('phone-menu-button')).toHaveCount(0)
    // Its ⋯ holds the page's layout, not the phone's items.
    await page.getByTestId('songs-actions-menu').click()
    await expect(page.locator('[role^=menuitem]')).toHaveCount(1)
    await expect(page.getByTestId('songs-settings')).toHaveCount(0)
    await expect(page.getByTestId('songs-add')).toHaveText(/\S/)
  })
})
