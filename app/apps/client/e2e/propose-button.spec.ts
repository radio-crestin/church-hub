import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  PUBLIC_ACCOUNT,
  WORSHIP_TEAM_ACCOUNT,
} from '../../server/src/service/users/defaultAccounts'

/**
 * The Worship team's big Propose button, top right of Songs and Bible: it
 * proposes the open song, or the verse they picked (a click picks a verse,
 * it never presents it); disabled with a hint while no verse is picked, and
 * "Proposed" while the control room hasn't answered, so nothing goes twice.
 * The control room gets both. Public, and an operator who presents, get no
 * button.
 */

const uniq = Date.now()
const SONG_TITLE = `E2E Big propose ${uniq}`

let worshipUserId = 0
let publicUserId = 0
let songId = 0

async function createUser(
  request: APIRequestContext,
  name: string,
  permissions: readonly string[],
) {
  const created = await request.post('/api/users', {
    data: { name, permissions: [...permissions] },
  })
  expect(created.ok(), await created.text()).toBe(true)
  return (await created.json()).data.user.id as number
}

/** Answers every proposal still waiting, so each run starts from none. */
async function dismissWaiting(request: APIRequestContext) {
  const { data } = await (await request.get('/api/proposals')).json()
  for (const { id, state } of data as { id: string; state: string }[]) {
    if (state === 'waiting') await request.post(`/api/proposals/${id}/dismiss`)
  }
}

async function signedIn(browser: Browser, userId: number) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1440, height: 900 },
  })
  const login = await context.request.post('/api/auth/login', {
    data: { userId },
  })
  expect(login.ok(), await login.text()).toBe(true)
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  return { context, page }
}

async function sendProposal(page: Page) {
  const dialog = page.getByTestId('propose-dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Propose', exact: true }).click()
  await expect(page.getByText('Sent to the control room')).toBeVisible()
  await expect(dialog).toBeHidden()
}

async function openGenesis1(page: Page) {
  await page.goto('/bible')
  await page
    .getByRole('button', { name: 'Geneza', exact: true })
    .first()
    .click()
  await page.getByRole('button', { name: '1', exact: true }).first().click()
  await expect(page.locator('[data-verse="3"]').first()).toBeVisible({
    timeout: 15_000,
  })
}

test.describe('The big Propose button', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 })

  test.beforeAll(async ({ request }) => {
    await dismissWaiting(request)
    await request.post('/api/presentation/clear-temporary')
    worshipUserId = await createUser(
      request,
      `E2E Worship team ${uniq}`,
      WORSHIP_TEAM_ACCOUNT.permissions,
    )
    publicUserId = await createUser(
      request,
      `E2E Public ${uniq}`,
      PUBLIC_ACCOUNT.permissions,
    )
    const song = await request.post('/api/songs', {
      data: {
        title: SONG_TITLE,
        slides: [{ content: '<p>First line</p>', sortOrder: 0 }],
      },
    })
    expect(song.ok(), await song.text()).toBe(true)
    songId = (await song.json()).data.id
  })

  test.afterAll(async ({ request }) => {
    await dismissWaiting(request)
    await request.delete(`/api/users/${worshipUserId}`)
    await request.delete(`/api/users/${publicUserId}`)
    await request.delete(`/api/songs/${songId}`)
  })

  test('the Worship team proposes the open song and a picked verse; the control room gets both', async ({
    browser,
    request,
  }) => {
    const { context, page } = await signedIn(browser, worshipUserId)
    const propose = page.getByTestId('propose-button')

    // The song: the button proposes it, then shows it waits.
    await page.goto(`/songs/${songId}`)
    await expect(propose).toHaveText('Propose', { timeout: 15_000 })
    await propose.click()
    await expect(page.getByTestId('propose-dialog')).toContainText(SONG_TITLE)
    await sendProposal(page)
    await expect(propose).toHaveText('Proposed')
    await expect(propose).toBeDisabled()
    await expect(propose).toHaveAttribute('data-state', 'proposed')

    // The Bible: nothing picked yet, so nothing to propose.
    await request.post('/api/presentation/clear-temporary')
    await openGenesis1(page)
    await expect(propose).toBeDisabled()
    await expect(propose).toHaveAttribute(
      'title',
      'Select a verse to propose it',
    )

    // A click picks the verse (it isn't presented), and the button takes it.
    const verse = page.locator('button[data-verse="3"]').first()
    await verse.click()
    await expect(verse).toHaveClass(/bg-selected/)
    await expect(propose).toBeEnabled()
    await propose.click()
    await expect(page.getByTestId('propose-dialog')).toContainText('1:3')
    await sendProposal(page)
    await expect(propose).toHaveText('Proposed')
    await expect(propose).toBeDisabled()

    const state = (await (await request.get('/api/presentation/state')).json())
      .data
    expect(state.temporaryContent).toBeNull()

    // The control room has both, waiting.
    const { data } = await (await request.get('/api/proposals')).json()
    const waiting = (
      data as {
        state: string
        title: string
        proposedBy: { userId: number }
      }[]
    ).filter(
      (p) => p.state === 'waiting' && p.proposedBy.userId === worshipUserId,
    )
    expect(waiting).toHaveLength(2)
    expect(waiting.some((p) => p.title === SONG_TITLE)).toBe(true)
    expect(waiting.some((p) => p.title.includes('1:3'))).toBe(true)

    // Answered, the song can be proposed again.
    const song = (data as { id: string; title: string }[]).find(
      (p) => p.title === SONG_TITLE,
    )
    await request.post(`/api/proposals/${song?.id}/dismiss`)
    await page.goto(`/songs/${songId}`)
    await expect(propose).toHaveText('Propose', { timeout: 15_000 })
    await expect(propose).toBeEnabled()
    await context.close()
  })

  test('Public and an operator get no big button', async ({
    browser,
    page: operator,
  }) => {
    const { context, page } = await signedIn(browser, publicUserId)
    await page.goto(`/songs/${songId}`)
    await expect(page.getByTestId('song-slide-0')).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByTestId('propose-button')).toHaveCount(0)
    await openGenesis1(page)
    await expect(page.getByTestId('propose-button')).toHaveCount(0)
    await context.close()

    await operator.goto(`/songs/${songId}`)
    await expect(operator.getByTestId('song-edit')).toBeVisible({
      timeout: 15_000,
    })
    await expect(operator.getByTestId('propose-button')).toHaveCount(0)
  })
})
