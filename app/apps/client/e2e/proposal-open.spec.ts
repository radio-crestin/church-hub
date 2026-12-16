import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * A proposal opens what it proposes, to look at it first: the operator's
 * Open on a song's proposal leads to its page, a click on a passage's
 * proposal to the Bible at its first verse; the proposer's Open does the
 * same. Nothing goes on the screens.
 */

const PROPOSER = ['songs.view', 'bible.view', 'control_room.propose']

let userId: number
let songId: number
let songTitle: string

async function dismissWaiting(request: APIRequestContext) {
  const { data } = await (await request.get('/api/proposals')).json()
  for (const { id, state } of data as { id: string; state: string }[]) {
    if (state === 'waiting') await request.post(`/api/proposals/${id}/dismiss`)
  }
}

async function nothingLive(request: APIRequestContext) {
  const { data } = await (await request.get('/api/presentation/state')).json()
  expect(data.temporaryContent ?? null).toBeNull()
}

/** The proposer, signed in on a phone, in English. */
async function proposerPhone(browser: Browser) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: { width: 360, height: 780 },
    hasTouch: true,
  })
  const login = await context.request.post('/api/auth/login', {
    data: { userId },
  })
  expect(login.ok()).toBe(true)
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  return { context, page }
}

function proposalRow(page: Page, testId: string, title: string | RegExp) {
  return page
    .getByTestId('proposals-panel')
    .getByTestId(testId)
    .filter({ has: page.getByTestId('proposal-title').getByText(title) })
}

test.beforeAll(async ({ browser, request }) => {
  await dismissWaiting(request)
  await request.post('/api/presentation/clear-temporary')
  const user = await request.post('/api/users', {
    data: { name: `E2E Open ${Date.now()}`, permissions: PROPOSER },
  })
  expect(user.ok()).toBe(true)
  userId = (await user.json()).data.user.id
  songTitle = `E2E Open proposal ${Date.now()}`
  const song = await request.post('/api/songs', {
    data: {
      title: songTitle,
      slides: [
        { content: '<p>Opening line</p>', sortOrder: 0 },
        { content: '<p>Proposed line</p>', sortOrder: 1 },
      ],
    },
  })
  expect(song.ok()).toBe(true)
  songId = (await song.json()).data.id
  const translations = (
    await (await request.get('/api/bible/translations')).json()
  ).data as { id: number }[]

  const { context } = await proposerPhone(browser)
  for (const target of [
    { kind: 'song', songId, slideIndex: 1 },
    {
      kind: 'bible',
      translationId: translations[0].id,
      bookCode: 'GEN',
      startChapter: 1,
      startVerse: 3,
      endChapter: 1,
      endVerse: 5,
    },
  ]) {
    const sent = await context.request.post('/api/proposals', {
      data: { target },
    })
    expect(sent.status()).toBe(201)
  }
  await context.close()
})

test.afterAll(async ({ request }) => {
  await dismissWaiting(request)
  await request.delete(`/api/users/${userId}`)
  await request.delete(`/api/songs/${songId}`)
})

test('a proposal opens its song or passage without presenting it, for the operator and the proposer', async ({
  browser,
  page: operator,
  request,
}) => {
  await setAppLanguage(operator, 'en')

  await test.step("the operator's Open leads to the proposed song's page", async () => {
    await operator.goto('/songs')
    await proposalRow(operator, 'incoming-proposal', songTitle)
      .getByTestId('proposal-open')
      .click()
    await expect(operator).toHaveURL(new RegExp(`/songs/${songId}(\\?|$)`))
    await expect(operator.getByText('Proposed line').first()).toBeVisible()
    await nothingLive(request)
  })

  await test.step('a click on a passage proposal opens the Bible at its first verse', async () => {
    await operator.goto('/songs')
    await proposalRow(operator, 'incoming-proposal', /1:3-5/)
      .getByTestId('proposal-summary')
      .click()
    await expect(operator).toHaveURL(/\/bible\?.*chapter=1.*verse=3/)
    // Selected, in view (the next chapter's verse 3 is rendered too).
    const selected = operator.locator(
      '[data-testid="bible-verse-row"].bg-selected',
    )
    await expect(selected).toHaveAttribute('data-verse', '3')
    await expect(selected).toBeInViewport()
    await nothingLive(request)
    // Still waiting: opening answers nothing.
    await operator.goto('/songs')
    await expect(
      operator.getByTestId('proposals-panel').getByTestId('incoming-proposal'),
    ).toHaveCount(2)
  })

  await test.step("the proposer's Open leads to the song too", async () => {
    const { context, page } = await proposerPhone(browser)
    try {
      await page.goto('/songs')
      await page.getByTestId('workspace-tab-proposals').click()
      await proposalRow(page, 'my-proposal', songTitle)
        .getByTestId('proposal-open')
        .click()
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}(\\?|$)`))
      await nothingLive(request)
    } finally {
      await context.close()
    }
  })
})
