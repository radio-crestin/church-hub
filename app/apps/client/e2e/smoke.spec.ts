import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * The smoke set's own flows: what no other spec walks end to end through the
 * UI. The rest of the set is tagged @smoke where it lives (`bun run
 * test:smoke`).
 */

test.describe.configure({ mode: 'serial' })

const smoke = { tag: '@smoke' }

/** What the projector shows: a song's id and slide, or a verse. */
async function onScreen(request: APIRequestContext) {
  const { data } = await (await request.get('/api/presentation/state')).json()
  const content = data?.temporaryContent
  if (content?.type === 'song') {
    return `song ${content.data.songId}:${content.data.currentSlideIndex}`
  }
  if (content?.type === 'bible') {
    return `bible ${content.data.chapter}:${content.data.currentVerseIndex + 1}`
  }
  return null
}

test.beforeEach(async ({ request }) => {
  await request.post('/api/presentation/clear-temporary')
})

test.afterAll(async ({ request }) => {
  await request.post('/api/presentation/clear-temporary')
})

test(
  'songs: a search finds a song, it opens, and a click presents its slide',
  smoke,
  async ({ page, request }) => {
    const title = `E2E Smoke Song ${Date.now()}`
    const created = await request.post('/api/songs', {
      data: {
        title,
        slides: [
          { content: 'Smoke first slide', sortOrder: 0 },
          { content: 'Smoke second slide', sortOrder: 1 },
        ],
      },
    })
    const songId = (await created.json()).data.id as number
    try {
      await page.goto('/songs')
      await page
        .getByPlaceholder(/search|caut/i)
        .first()
        .fill(title)
      await page.getByTestId('song-card').filter({ hasText: title }).click()
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))

      await page.getByTestId('song-slide-1').click()
      await expect(page.getByTestId('song-slide-1')).toHaveClass(/ring-live/)
      await expect.poll(() => onScreen(request)).toBe(`song ${songId}:1`)
    } finally {
      await request.delete(`/api/songs/${songId}`)
    }
  },
)

test(
  'Bible: a chapter opens, a verse is presented, and Next presents the next one',
  smoke,
  async ({ page, request }) => {
    await page.goto('/bible')
    await page
      .getByRole('button', { name: 'Geneza', exact: true })
      .first()
      .click()
    await page.getByRole('button', { name: '2', exact: true }).first().click()

    const chapter = page
      .locator('[data-chapter-group]')
      .filter({ has: page.locator('.sticky', { hasText: / 2$/ }) })
    await chapter.locator('button[data-verse="4"]').click()
    await expect.poll(() => onScreen(request)).toBe('bible 2:4')

    await page
      .locator('[data-tooltip="Next verse"], [data-tooltip="Versetul următor"]')
      .click()
    await expect.poll(() => onScreen(request)).toBe('bible 2:5')
    await expect(
      page.locator('button.ring-live span.font-semibold').first(),
    ).toHaveText('5')
  },
)

test(
  'a member signs in with a password and is refused an admin page',
  smoke,
  async ({ browser, request }, testInfo) => {
    const name = `E2E Smoke Member ${Date.now()}`
    const password = 'smoke-password-1'
    const created = await request.post('/api/users', {
      data: { name, permissions: ['songs.view'], password },
    })
    const userId = (await created.json()).data.user.id as number
    const signedOut = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      const page = await signedOut.newPage()
      await page.goto('/')
      await page.getByRole('button', { name: new RegExp(name) }).click()
      await page.locator('#login-password').fill(password)
      await page.getByRole('button', { name: /sign in|conectează-te/i }).click()
      await expect(page.getByTestId('main-sidebar')).toBeVisible()

      await page.goto('/settings/users')
      await expect(page).not.toHaveURL(/\/settings/)
      expect((await page.request.get('/api/users')).status()).toBe(403)
    } finally {
      await signedOut.close()
      await request.delete(`/api/users/${userId}`)
    }
  },
)
