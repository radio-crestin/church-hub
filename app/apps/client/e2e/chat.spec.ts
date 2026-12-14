import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { lanBaseUrl } from './helpers/lan-address'
import { rawRequest } from './helpers/raw-request'
import { WORSHIP_TEAM_ACCOUNT } from '../../server/src/service/users/defaultAccounts'

/**
 * Messages: a singer of the worship team writes to the control room; the
 * operator sees it unread in the sidebar and under the Control Room's queue
 * and answers with a quick reply; the singer reads the answer, on a phone
 * too, where "More" carries the unread dot. Someone without `chat.use` has
 * no Messages page.
 */

const PHONE = { width: 390, height: 844 }
const createdUsers: number[] = []

async function addUser(request: APIRequestContext, permissions: string[]) {
  const name = `E2E Singer ${Date.now()}`
  const created = await request.post('/api/users', {
    data: { name, permissions },
  })
  expect(created.ok()).toBe(true)
  const { data } = await created.json()
  createdUsers.push(data.user.id)
  return { name, token: data.token as string }
}

/** A device on the church network, signed in with the user's link. */
async function signIn(
  browser: Browser,
  token: string,
  viewport?: typeof PHONE,
): Promise<Page> {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport,
  })
  const page = await context.newPage()
  await page.goto(`${lanBaseUrl()}/api/auth/user/${encodeURIComponent(token)}`)
  await page.getByRole('button', { name: /Sign in|Conectează/ }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/api/'))
  return page
}

/**
 * Opens Messages and waits until they count as read: the suite's server
 * keeps the messages other specs sent. The list shows first, and its read
 * mark is saved just after (an effect, in localStorage): leaving before
 * that leaves them unread.
 */
async function readAll(page: Page, base = '') {
  await page.goto(`${base}/chat`)
  const last = page.getByTestId('chat-message').last()
  const empty = page.getByText(/^(No messages yet\.|Niciun mesaj încă\.)$/)
  await expect(last.or(empty)).toBeVisible()
  if ((await last.count()) === 0) return
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(localStorage).some((key) =>
          key.startsWith('church-hub:chat-read:'),
        ),
      ),
    )
    .toBe(true)
}

test.afterAll(async ({ request }) => {
  for (const id of createdUsers) await request.delete(`/api/users/${id}`)
})

test.beforeEach(async ({ page }) => {
  await setAppLanguage(page, 'en')
})

test('the worship team writes, the operator answers from the Control Room', async ({
  page,
  browser,
  request,
}) => {
  const singer = await addUser(request, [...WORSHIP_TEAM_ACCOUNT.permissions])
  await readAll(page)
  await page.goto('/present')
  await expect(page.getByTestId('control-room-chat')).toBeVisible()

  const singerPage = await signIn(browser, singer.token)
  try {
    await singerPage.goto(`${lanBaseUrl()}/chat`)
    // A singer has no quick replies: those are the operator's.
    await expect(singerPage.getByTestId('chat-conversation')).toBeVisible()
    await expect(
      singerPage.getByRole('group', { name: 'Quick replies' }),
    ).toHaveCount(0)
    const question = `Can we start with verse 2? <b>${Date.now()}</b>`
    await singerPage.getByTestId('chat-input').fill(question)
    await singerPage.getByTestId('chat-input').press('Enter')
    await expect(singerPage.getByTestId('chat-input')).toHaveValue('')
    await expect(
      singerPage.getByTestId('chat-message').filter({ hasText: question }),
    ).toHaveAttribute('data-mine', 'true')

    // The operator: a quiet badge in the sidebar and on the closed panel.
    await expect(page.getByTestId('sidebar-unread-chat')).toHaveText('1')
    await expect(page.getByTestId('chat-unread-pill')).toHaveText(
      '1 new message',
    )
    await page.getByTestId('control-room-chat-toggle').click()
    const received = page
      .getByTestId('chat-message')
      .filter({ hasText: question })
    // Shown as text, never as HTML.
    await expect(received).toContainText(singer.name)
    await expect(received.locator('b')).toHaveCount(0)
    await expect(page.getByTestId('sidebar-unread-chat')).toHaveCount(0)

    await page
      .getByRole('group', { name: 'Quick replies' })
      .getByRole('button', { name: 'Coming up' })
      .click()

    const answer = singerPage
      .getByTestId('chat-message')
      .filter({ hasText: 'Coming up' })
      .last()
    await expect(answer).toHaveAttribute('data-mine', 'false')
  } finally {
    await singerPage.context().close()
  }
})

test('on a phone, a new message puts a dot on More and a badge on Messages', async ({
  browser,
  request,
  baseURL,
}) => {
  const singer = await addUser(request, [...WORSHIP_TEAM_ACCOUNT.permissions])
  // An operator of its own: the super admin's 5 messages in 10 seconds are
  // shared with the other tests.
  const operator = await addUser(request, ['control_room.control', 'chat.use'])
  const phone = await signIn(browser, singer.token, PHONE)
  try {
    await readAll(phone, lanBaseUrl())
    await phone.goto(`${lanBaseUrl()}/songs`)
    await expect(phone.getByTestId('mobile-tab-more-unread')).toHaveCount(0)

    const sent = await rawRequest(baseURL as string, '/api/chat/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Auth': operator.token,
      },
      body: JSON.stringify({ text: `Start in 2 minutes ${Date.now()}` }),
    })
    expect(sent.status).toBe(201)

    await expect(phone.getByTestId('mobile-tab-more-unread')).toBeVisible()
    await phone.getByTestId('mobile-tab-more').click()
    await expect(phone.getByTestId('sidebar-unread-chat')).toHaveText('1')
    await phone.getByTestId('sidebar-link-chat').click()
    await expect(phone.getByTestId('chat-conversation')).toBeVisible()
    await expect(phone.getByTestId('mobile-tab-more-unread')).toHaveCount(0)
  } finally {
    await phone.context().close()
  }
})

test('without chat.use there is no Messages page', async ({
  browser,
  request,
}) => {
  const reader = await addUser(request, ['songs.view'])
  const readerPage = await signIn(browser, reader.token)
  try {
    await readerPage.goto(`${lanBaseUrl()}/songs`)
    await expect(readerPage.getByTestId('sidebar-link-songs')).toBeVisible()
    await expect(readerPage.getByTestId('sidebar-link-chat')).toHaveCount(0)
    await readerPage.goto(`${lanBaseUrl()}/chat`)
    await expect(readerPage.getByTestId('chat-conversation')).toHaveCount(0)
  } finally {
    await readerPage.context().close()
  }
})
