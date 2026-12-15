import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { selectOption } from './helpers/select-option'

/**
 * The Worship team proposes, the control room answers. On a phone, a
 * worship-team account proposes a song's slide (its menu, with a note) and a
 * Bible passage (a verse's menu, up to a later verse); in the control room
 * the operator sees how many wait, presents the slide (it goes live) and
 * dismisses the passage; the proposer sees both answers, and withdraws a
 * proposal of the song while it still waits.
 */

// The server holds one presentation state: no sibling test may present.
test.describe.configure({ mode: 'serial' })

const PROPOSER = ['songs.view', 'bible.view', 'control_room.propose']

let userId: number
let songId: number
let songTitle: string

/** Answers every proposal still waiting, so the counts start from none. */
async function dismissWaiting(request: APIRequestContext) {
  const { data } = await (await request.get('/api/proposals')).json()
  for (const { id, state } of data as { id: string; state: string }[]) {
    if (state === 'waiting') await request.post(`/api/proposals/${id}/dismiss`)
  }
}

test.beforeAll(async ({ request }) => {
  await dismissWaiting(request)
  const user = await request.post('/api/users', {
    data: { name: `E2E Worship ${Date.now()}`, permissions: PROPOSER },
  })
  expect(user.ok()).toBe(true)
  userId = (await user.json()).data.user.id
  songTitle = `E2E Proposed ${Date.now()}`
  const song = await request.post('/api/songs', {
    data: {
      title: songTitle,
      slides: [
        { content: '<p>Opening line</p>', sortOrder: 0 },
        { content: '<p>Line to propose</p>', sortOrder: 1 },
      ],
    },
  })
  expect(song.ok()).toBe(true)
  songId = (await song.json()).data.id
})

test.afterAll(async ({ request }) => {
  await dismissWaiting(request)
  await request.post('/api/presentation/clear-temporary')
  await request.delete(`/api/users/${userId}`)
  await request.delete(`/api/songs/${songId}`)
})

/** The worship team's phone, signed in, in English. */
async function worshipPhone(browser: Browser) {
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

/** Proposes what the open dialog holds, with `note`. */
async function sendProposal(page: Page, note?: string) {
  const dialog = page.getByTestId('propose-dialog')
  await expect(dialog).toBeVisible()
  if (note) await dialog.getByTestId('propose-note').fill(note)
  await dialog.getByRole('button', { name: 'Propose', exact: true }).click()
  await expect(page.getByText('Sent to the control room')).toBeVisible()
  await expect(dialog).toBeHidden()
}

async function liveSong(request: APIRequestContext) {
  const { data } = await (await request.get('/api/presentation/state')).json()
  const content = data.temporaryContent
  return content?.type === 'song'
    ? { songId: content.data.songId, slide: content.data.currentSlideIndex }
    : null
}

/** The proposer's own list, opened from the page header. */
async function myProposals(page: Page) {
  await page.getByTestId('proposals-button').click()
  return page.getByTestId('proposals-panel')
}

test('a slide and a passage proposed from a phone are presented or dismissed, withdrawn while waiting, or queued after the live step', async ({
  browser,
  page: operator,
  request,
}) => {
  await test.step('a slide and a passage proposed from a phone; the operator presents one and dismisses the other', async () => {
    const { context, page } = await worshipPhone(browser)
    try {
      // A song's slide, from its menu (a long press on a phone).
      await page.goto(`/songs/${songId}`)
      await page.getByTestId('song-slide-1').click({ button: 'right' })
      await page.getByTestId('menu-propose').click()
      await expect(page.getByTestId('propose-dialog')).toContainText(
        `${songTitle} · slide 2`,
      )
      await sendProposal(page, 'For after the sermon')

      // A passage, from a verse's menu, up to verse 3.
      await page.goto('/bible')
      await page
        .getByRole('button', { name: 'Geneza', exact: true })
        .first()
        .click()
      await page.getByRole('button', { name: '1', exact: true }).first().click()
      const verse = page.locator('button[data-verse="1"]').first()
      await expect(verse).toBeVisible({ timeout: 15000 })
      await verse.click({ button: 'right' })
      await page.getByTestId('menu-propose').click()
      await selectOption(page.getByTestId('propose-until-verse'), '3')
      await expect(page.getByTestId('propose-dialog')).toContainText('1:1-3')
      await sendProposal(page)

      // The control room: two wait.
      await setAppLanguage(operator, 'en')
      await operator.goto('/present')
      await expect(operator.getByTestId('proposals-count')).toHaveText('2')
      await operator.getByTestId('proposals-button').click()
      const incoming = operator.getByTestId('incoming-proposal')
      await expect(incoming).toHaveCount(2)
      const slideRow = incoming.filter({ hasText: songTitle })
      await expect(slideRow).toContainText('For after the sermon')
      await expect(slideRow).toContainText('Line to propose')
      await slideRow.getByTestId('proposal-present').click()
      await expect.poll(() => liveSong(request)).toEqual({ songId, slide: 1 })
      await expect(slideRow).toHaveCount(0)
      await incoming
        .filter({ hasText: '1:1-3' })
        .getByTestId('proposal-dismiss')
        .click()
      await expect(incoming).toHaveCount(0)
      await expect(operator.getByTestId('proposals-count')).toBeHidden()

      // The proposer sees both answers, live.
      const panel = await myProposals(page)
      await expect(
        panel.getByTestId('my-proposal').filter({ hasText: songTitle }),
      ).toHaveAttribute('data-state', 'presented')
      await expect(
        panel.getByTestId('my-proposal').filter({ hasText: '1:1-3' }),
      ).toHaveAttribute('data-state', 'dismissed')
    } finally {
      await context.close()
    }
  })
  await test.step('a proposal still waiting can be withdrawn', async () => {
    const { context, page } = await worshipPhone(browser)
    try {
      await page.goto(`/songs/${songId}`)
      await page.getByTestId('propose-button').click()
      await sendProposal(page)

      const panel = await myProposals(page)
      const waiting = panel.locator(
        '[data-testid="my-proposal"][data-state="waiting"]',
      )
      await expect(waiting).toHaveCount(1)
      await waiting.getByTestId('proposal-withdraw').click()
      await expect(waiting).toHaveCount(0)
    } finally {
      await context.close()
    }
  })
  await test.step('added to the queue, a proposal lands right after the live step', async () => {
    const around: number[] = []
    for (const name of ['before', 'after']) {
      const song = await request.post('/api/songs', {
        data: {
          title: `E2E Queue ${name} ${Date.now()}`,
          slides: [{ content: `<p>${name}</p>`, sortOrder: 0 }],
        },
      })
      around.push((await song.json()).data.id)
    }
    const { context, page } = await worshipPhone(browser)
    try {
      // The queue runs: its first song is on the screens.
      const queueId = await setQueue(request, around)
      const live = await request.post('/api/presentation/temporary-song', {
        data: {
          songId: around[0],
          slideIndex: 0,
          scheduleId: queueId,
          scheduleItemIndex: 0,
        },
      })
      expect(live.ok()).toBe(true)
      const sent = await context.request.post('/api/proposals', {
        data: { target: { kind: 'song', songId } },
      })
      expect(sent.status()).toBe(201)

      await setAppLanguage(operator, 'en')
      await operator.goto('/present')
      await operator.getByTestId('proposals-button').click()
      const row = operator
        .getByTestId('incoming-proposal')
        .filter({ hasText: songTitle })
      await expect(row.getByTestId('proposal-queue')).toHaveText(
        'Add to the queue',
      )
      await row.getByTestId('proposal-queue').click()
      await expect(row).toHaveCount(0)
      await expect
        .poll(async () => (await queueSongs(request)).songIds)
        .toEqual([around[0], songId, around[1]])

      // The proposer sees it was added for later.
      await page.goto(`/songs/${songId}`)
      const panel = await myProposals(page)
      await expect(
        panel.locator('[data-testid="my-proposal"][data-state="queued"]'),
      ).toContainText('Added for later')
    } finally {
      await context.close()
      await setQueue(request, [])
      for (const id of around) await request.delete(`/api/songs/${id}`)
    }
  })
})

/** The queue's id and its songs, in their order. */
async function queueSongs(request: APIRequestContext) {
  const queue = (await (await request.get('/api/schedules/queue')).json()).data
  const { data } = await (
    await request.get(`/api/schedules/${queue.id}`)
  ).json()
  return {
    id: queue.id as number,
    songIds: (data.items as { songId: number | null }[]).map((i) => i.songId),
  }
}

async function setQueue(request: APIRequestContext, songIds: number[]) {
  const { id } = await queueSongs(request)
  await request.put(`/api/schedules/${id}/items/replace`, {
    data: { items: [] },
  })
  for (const songId of songIds) {
    const added = await request.post(`/api/schedules/${id}/items`, {
      data: { songId },
    })
    expect(added.ok()).toBe(true)
  }
  return id
}
