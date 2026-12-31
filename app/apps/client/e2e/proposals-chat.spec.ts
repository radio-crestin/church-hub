import {
  type APIRequestContext,
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { chatCall, markAllChatRead } from './helpers/chat-api'
import { lanBaseUrl } from './helpers/lan-address'
import { queueSongs, setQueue } from './helpers/queue'

/**
 * Each proposal is also a card in the chat's first room (General), from its
 * proposer: unread and told of like a message. The operator presents it,
 * adds it to the queue or dismisses it from there, and the card follows its
 * state, a withdrawn one too; who may not answer only opens it. A guest of
 * the room never gets a card. On the Songs and Bible pages, Propuneri sits
 * right after Marcaje, before Programe, on a phone's tabs too.
 */

// The server holds one presentation state and one queue: no sibling may use them.
test.describe.configure({ mode: 'serial' })

const PROPOSER = [
  'songs.view',
  'bible.view',
  'control_room.propose',
  'chat.use',
]
const PHONE = { width: 390, height: 844 }
/** The suite's server keeps the cards of earlier runs: notes of this one. */
const RUN = Date.now()
const note = (text: string) => `${text} ${RUN}`

let userId: number
let proposerName: string
let songId: number
let songTitle: string

async function dismissWaiting(request: APIRequestContext) {
  const { data } = await (await request.get('/api/proposals')).json()
  for (const { id, state } of data as { id: string; state: string }[]) {
    if (state === 'waiting') await request.post(`/api/proposals/${id}/dismiss`)
  }
}

test.beforeAll(async ({ request }) => {
  await dismissWaiting(request)
  proposerName = `E2E Card Singer ${Date.now()}`
  const user = await request.post('/api/users', {
    data: { name: proposerName, permissions: PROPOSER },
  })
  expect(user.ok()).toBe(true)
  userId = (await user.json()).data.user.id
  songTitle = `E2E Card Song ${Date.now()}`
  const song = await request.post('/api/songs', {
    data: {
      title: songTitle,
      slides: [{ content: '<p>Card line</p>', sortOrder: 0 }],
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

/** The proposer's phone, signed in, in English. */
async function proposerPhone(browser: Browser) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: PHONE,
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

/** Proposes the song with a note; the proposal's id. */
async function propose(request: APIRequestContext, note: string) {
  const sent = await request.post('/api/proposals', {
    data: { target: { kind: 'song', songId }, note },
  })
  expect(sent.status()).toBe(201)
  return (await sent.json()).data.id as string
}

/** The chat's first room: where every card goes. */
async function generalRoom(request: APIRequestContext) {
  const { data } = await (await request.get('/api/chat/rooms')).json()
  return data[0] as { id: number; name: string }
}

/** Messages, open at that room (this device's choice of room). */
async function openRoom(page: Page, roomId: number) {
  await page.evaluate(
    (id) => localStorage.setItem('church-hub:chat-room', String(id)),
    roomId,
  )
  await page.goto('/chat')
  await expect(page.getByTestId('chat-conversation')).toBeVisible()
}

const card = (page: Page, note: string): Locator =>
  page.getByTestId('chat-proposal-card').filter({ hasText: note })

/** A card nobody may answer: it opens its song, but has no answers. */
async function expectOnlyOpen(proposal: Locator) {
  await expect(proposal.getByTestId('proposal-open')).toBeVisible()
  await expect(
    proposal.getByTestId(/^proposal-(present|queue|dismiss)$/),
  ).toHaveCount(0)
}

async function liveSongId(request: APIRequestContext) {
  const { data } = await (await request.get('/api/presentation/state')).json()
  const content = data.temporaryContent
  return content?.type === 'song' ? content.data.songId : null
}

test('each proposal is a card in General, answered from there', async ({
  browser,
  page: operator,
  request,
}) => {
  const general = await generalRoom(request)
  await setQueue(request, [])
  await setAppLanguage(operator, 'en')
  await operator.goto('/songs')
  await markAllChatRead(operator)
  // What the first list holds is never told of: wait for it.
  const listed = operator.waitForResponse((response) =>
    /\/api\/chat\/rooms(\?|$)/.test(response.url()),
  )
  await operator.reload()
  await listed
  const { context, page: phone } = await proposerPhone(browser)
  try {
    // Unread and told of, like any message.
    await propose(context.request, note('Present me'))
    await expect(operator.getByTestId('sidebar-unread-chat')).toHaveText('1')
    await expect(
      operator.getByText(`${proposerName} proposes “${songTitle}”`),
    ).toBeVisible()
    await propose(context.request, note('Queue me'))
    await propose(context.request, note('Dismiss me'))
    const withdrawn = await propose(context.request, note('Withdraw me'))

    // Who may only propose sees the card, without the operator's buttons.
    await phone.goto('/songs')
    await openRoom(phone, general.id)
    await expect(card(phone, note('Present me'))).toHaveAttribute(
      'data-state',
      'waiting',
    )
    await expect(card(phone, note('Present me'))).toContainText(songTitle)
    await expectOnlyOpen(card(phone, note('Present me')))

    await openRoom(operator, general.id)
    await expect(operator.getByTestId('sidebar-unread-chat')).toHaveCount(0)

    await card(operator, note('Present me'))
      .getByTestId('proposal-present')
      .click()
    await expect.poll(() => liveSongId(request)).toBe(songId)
    await expect(card(operator, note('Present me'))).toHaveAttribute(
      'data-state',
      'presented',
    )
    await expect(card(operator, note('Present me'))).toContainText(
      'Shown on screen',
    )
    await expect(
      card(operator, note('Present me')).getByTestId('proposal-present'),
    ).toHaveCount(0)

    const queue = card(operator, note('Queue me')).getByTestId('proposal-queue')
    await expect(queue).toHaveText('Add to the queue')
    await queue.click()
    await expect
      .poll(async () => (await queueSongs(request)).songIds)
      .toEqual([songId])
    await expect(card(operator, note('Queue me'))).toHaveAttribute(
      'data-state',
      'queued',
    )

    await card(operator, note('Dismiss me'))
      .getByTestId('proposal-dismiss')
      .click()
    await expect(card(operator, note('Dismiss me'))).toHaveAttribute(
      'data-state',
      'dismissed',
    )

    const withdraw = await context.request.delete(`/api/proposals/${withdrawn}`)
    expect(withdraw.status()).toBe(200)
    await expect(card(operator, note('Withdraw me'))).toHaveAttribute(
      'data-state',
      'withdrawn',
    )
    await expect(card(operator, note('Withdraw me'))).toContainText('Withdrawn')
    await expectOnlyOpen(card(operator, note('Withdraw me')))

    // The proposer's card follows too.
    await expect(card(phone, note('Present me'))).toHaveAttribute(
      'data-state',
      'presented',
    )
  } finally {
    await context.close()
    await setQueue(request, [])
    await request.post('/api/presentation/clear-temporary')
  }
})

test('a guest of General never gets a proposal card', async ({
  browser,
  request,
}) => {
  const general = await generalRoom(request)
  const { context } = await proposerPhone(browser)
  try {
    const id = await propose(context.request, note('Not for guests'))
    const team = await (
      await request.get(`/api/chat/rooms/${general.id}/messages`)
    ).json()
    expect(
      team.data.some((m: { proposalId: string }) => m.proposalId === id),
    ).toBe(true)
    expect(team.proposals.some((p: { id: string }) => p.id === id)).toBe(true)

    const made = await request.post(`/api/chat/rooms/${general.id}/links`)
    expect(made.status()).toBe(201)
    const link = (await made.json()).data as { id: string; token: string }
    try {
      const read = await chatCall(
        lanBaseUrl(),
        link.token,
        'GET',
        '/api/chat/guest/messages',
      )
      expect(read.status).toBe(200)
      const page = JSON.parse(read.body)
      expect(
        page.data.every((m: { proposalId: unknown }) => m.proposalId === null),
      ).toBe(true)
      expect(page.proposals).toBeUndefined()
      expect(read.body).not.toContain(id)
      expect(read.body).not.toContain(note('Not for guests'))
    } finally {
      await request.delete(`/api/chat/links/${link.id}`)
    }
  } finally {
    await context.close()
  }
})

/** The test ids of the workspace panels a column holds, top to bottom. */
function panelsOf(column: Locator) {
  return column
    .locator('[data-testid^="workspace-panel-"]')
    .evaluateAll((panels) =>
      panels
        .map((panel) => (panel as HTMLElement).dataset.testid ?? '')
        .map((id) => id.replace('workspace-panel-', ''))
        .filter((id) => id !== 'ghost'),
    )
}

test('Propuneri sits after Marcaje and before Programe', async ({
  page: operator,
}) => {
  await setAppLanguage(operator, 'en')
  // Every section shown, to see them all in their order.
  await operator.addInitScript(() => {
    for (const section of [
      'songs-list:schedules',
      'bible:bookmarks',
      'bible:topics',
      'bible:programs',
    ])
      window.localStorage.setItem(`${section}-open`, 'true')
  })
  await operator.goto('/songs')
  await expect
    .poll(() => panelsOf(operator.getByTestId('workspace-column-col-2')))
    .toEqual(['bookmarks', 'history', 'proposals', 'schedules'])

  await operator.goto('/bible')
  await expect
    .poll(() => panelsOf(operator.getByTestId('workspace-column-col-3')))
    .toEqual(['history', 'bookmarks', 'proposals', 'topics', 'programs'])

  // A phone's tabs, in the same order.
  await operator.setViewportSize(PHONE)
  await operator.goto('/songs')
  const tabs = operator.locator('[data-testid^="workspace-tab-"]')
  await expect(tabs.first()).toBeVisible()
  await expect
    .poll(() =>
      tabs.evaluateAll((all) =>
        all.map((tab) => (tab as HTMLElement).dataset.testid),
      ),
    )
    .toEqual([
      'workspace-tab-list',
      'workspace-tab-bookmarks',
      'workspace-tab-history',
      'workspace-tab-proposals',
      'workspace-tab-schedules',
    ])
})
