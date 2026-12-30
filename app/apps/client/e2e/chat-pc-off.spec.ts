import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { type ChatMessage, chatCall } from './helpers/chat-api'
import { deviceChatKeys, pcChatKeys } from './helpers/chat-keys'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { joinTarget } from './helpers/join-target'
import { mintDevice } from './helpers/mint-device'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import { waitForApp } from './helpers/web-app'
import type { LiveTarget } from '../../server/src/service/live-sync/liveUrl'

/**
 * Messages with the church PC off (CH-246): once a super admin turns the
 * church's cloud chat on, two members whose devices run the church in
 * their browser write to each other through the church's chat log on the
 * backend, each message sealed on the device with the church's chat key,
 * so the bucket holds none of their words. A message written offline waits,
 * marked not sent yet, and goes once the device is back online. What A
 * writes is told of and unread on A's own other device, with the PC off and
 * on (CH-392). The PC,
 * on again, has every message; a device it removes can no longer read the
 * log, and what comes after is sealed with a key it never had. With the
 * switch off, Messages waits for the PC again.
 */

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
/** The church PC: a server of its own, so the spec can turn it off and on. */
const pc = new ExtraServer()
const pcEnv = () => ({
  CHURCH_HUB_SYNC_URL: service.url,
  CHURCH_HUB_BACKEND_URL: service.url,
  CHURCH_HUB_SIGNALING_URL: service.url,
  CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
})
/** The room every church starts with. */
const GENERAL = 1

type Member = 'a' | 'b'
/** Each member's device, and A's second one. */
type Device = Member | 'a2'

/** The PC's messages in General. */
async function pcMessages(api: APIRequestContext): Promise<string[]> {
  const res = await api.get(`/api/chat/rooms/${GENERAL}/messages`)
  expect(res.status()).toBe(200)
  return ((await res.json()).data as ChatMessage[]).map((one) => one.text)
}

/** The objects under the church's chat log on the bucket. */
const chatLogObjects = (churchId: string) =>
  [...s3.objects.keys()].filter((key) => key.includes(`chat/${churchId}/`))

/** Opens Messages on a joined device (its address: `/<slug>/…`). */
async function openChat(page: Page) {
  const slug = new URL(page.url()).pathname.split('/')[1]
  await page.goto(`${publicApp.url}/${slug}/chat`)
  await waitForApp(page)
}

const message = (page: Page, text: string) =>
  page.getByTestId('chat-message').filter({ hasText: text })

async function send(page: Page, text: string) {
  await page.getByTestId('chat-input').fill(text)
  await page.getByTestId('chat-send').click()
}

/** The church's chat log, read with a device's token. */
async function readLog({ churchId, token }: LiveTarget) {
  const res = await fetch(
    `${service.url}/chat/churches/${churchId}/messages?after=0`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  return {
    status: res.status,
    messages: res.ok
      ? ((await res.json()).messages as { keyId: string }[])
      : [],
  }
}

test.describe
  .serial('Messages with the church PC off', () => {
    test.setTimeout(300_000)

    const stamp = Date.now()
    const links = { a: '', b: '', a2: '' }
    let tokenOfA = ''
    const targets = {} as Record<Member, LiveTarget>
    const names = { a: `E2E Chat A ${stamp}`, b: `E2E Chat B ${stamp}` }
    const pages = {} as Record<Device, Page>
    const contexts = {} as Record<Device, BrowserContext>
    const said = {
      pc: `From the PC ${stamp}`,
      a: `Hello from A ${stamp}`,
      b: `Reply from B ${stamp}`,
      offline: `Written offline ${stamp}`,
      toMyself: `To my other device ${stamp}`,
      afterRemoval: `After B left ${stamp}`,
    }
    let churchId = ''

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      await publicApp.start()
    })

    test.afterAll(async () => {
      test.setTimeout(120_000)
      try {
        for (const context of Object.values(contexts)) await context.close()
        await pc.dispose()
      } finally {
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('the PC links the church, its cloud chat is turned on, the PC writes, then turns off', async ({
      browser,
    }) => {
      await pc.start(pcEnv())
      const api = await pc.adminRequest()
      // Not linked yet: the PC's Messages offers the link, for the chat to
      // go on with the computer off.
      const setUp = await browser.newContext({
        storageState: await api.storageState(),
        baseURL: pc.baseURL,
      })
      const pcPage = await setUp.newPage()
      await pcPage.goto('/chat')
      await pcPage.getByTestId('chat-cloud-link-hint').getByRole('link').click()
      await expect(pcPage).toHaveURL(/\/settings\/cloud/)
      await setUp.close()
      const connected = await api.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      churchId = (await connected.json()).data.churchId
      for (const member of ['a', 'b'] as const) {
        const user = await api.post('/api/users', {
          data: { name: names[member], permissions: ['chat.use'] },
        })
        expect(user.ok()).toBe(true)
        const { data } = await user.json()
        const userId = data.user.id
        if (member === 'a') {
          tokenOfA = data.token
          links.a2 = await mintDevice(api, userId, 'E2E chat a2')
        }
        links[member] = await mintDevice(api, userId, `E2E chat ${member}`)
        // Asked now: once removed, its token can't ask which church it was.
        targets[member] = await joinTarget(service.url, links[member])
      }

      // Off until a super admin turns it on: the PC keeps its chat to itself.
      await expect
        .poll(
          async () => (await (await api.get('/api/chat/cloud')).json()).data,
        )
        .toEqual({ status: 'off' })
      await service.runScript('setChatLog.ts', [churchId, 'on'])
      // The service sees the switch within its church cache's 15 s.
      await expect
        .poll(async () => (await readLog(targets.a)).status, {
          timeout: 30_000,
        })
        .toBe(200)

      const sent = await api.post(`/api/chat/rooms/${GENERAL}/messages`, {
        data: { text: said.pc },
      })
      expect(sent.status()).toBe(201)
      await expect
        .poll(() => chatLogObjects(churchId).length, { timeout: 60_000 })
        .toBeGreaterThan(0)
      // The PC knows it once the service has answered, just after.
      await expect
        .poll(
          async () =>
            (await (await api.get('/api/chat/cloud')).json()).data.status,
        )
        .toBe('on')
      await api.dispose()
      await pc.stop()
    })

    test('with the PC off, A and B write to each other; the bucket holds none of their words', async ({
      browser,
    }) => {
      for (const member of ['a', 'b'] as const) {
        contexts[member] = await browser.newContext()
        pages[member] = await contexts[member].newPage()
        await pages[member].goto(links[member])
        await waitForApp(pages[member])
        await expect(pages[member].locator('html')).toHaveAttribute(
          'data-app-runtime',
          'browser',
        )
        await openChat(pages[member])
        await expect(pages[member].getByTestId('chat-page')).toBeVisible()
        await expect(
          pages[member].getByText('The church computer is off.'),
        ).toBeVisible()
        await expect(message(pages[member], said.pc)).toBeVisible({
          timeout: 30_000,
        })
      }
      const { a, b } = pages

      await send(a, said.a)
      await expect(message(b, said.a)).toBeVisible({ timeout: 30_000 })
      await expect(message(b, said.a)).toContainText(names.a)
      await send(b, said.b)
      await expect(message(a, said.b)).toBeVisible({ timeout: 30_000 })
      await expect(message(a, said.b)).toContainText(names.b)

      // A reload reads the log again: the conversation is still there.
      await a.reload()
      await waitForApp(a)
      await expect(message(a, said.a)).toBeVisible({ timeout: 30_000 })
      await expect(message(a, said.b)).toBeVisible()

      for (const [key, body] of s3.objects) {
        for (const text of [said.pc, said.a, said.b]) {
          expect(body.includes(text), `${key} holds “${text}”`).toBe(false)
        }
      }
    })

    test('a message written offline waits, marked not sent yet, and goes once back online', async () => {
      const { a, b } = pages
      await contexts.a.setOffline(true)
      await send(a, said.offline)
      const waiting = message(a, said.offline)
      await expect(waiting.getByTestId('chat-message-pending')).toBeVisible()
      // Nothing may arrive: longer than a message takes.
      await a.waitForTimeout(3000)
      await expect(message(b, said.offline)).toHaveCount(0)

      await contexts.a.setOffline(false)
      await expect(message(b, said.offline)).toBeVisible({ timeout: 30_000 })
      await expect(waiting.getByTestId('chat-message-pending')).toHaveCount(0)
    })

    test('what A writes is told of and unread on A’s other device until opened there', async ({
      browser,
    }) => {
      contexts.a2 = await browser.newContext()
      pages.a2 = await contexts.a2.newPage()
      const { a, a2 } = pages
      await a2.goto(links.a2)
      await waitForApp(a2)
      // Someone who may only chat starts in Messages, which reads what is there.
      await expect(message(a2, said.offline)).toBeVisible({ timeout: 30_000 })
      const slug = new URL(a2.url()).pathname.split('/')[1]
      await a2.goto(`${publicApp.url}/${slug}/notifications`)
      await waitForApp(a2)
      const badge = a2.getByTestId('sidebar-unread-chat')
      await expect(a2.getByTestId('sidebar-link-chat')).toBeVisible()
      await expect(badge).toHaveCount(0)

      await send(a, said.toMyself)
      await expect(
        a2.getByText(new RegExp(`General · .*${said.toMyself}`)),
      ).toBeVisible({ timeout: 30_000 })
      await expect(badge).toHaveText('1')
      await expect(
        a.getByText(new RegExp(`General · .*${said.toMyself}`)),
      ).toHaveCount(0)
      await expect(a.getByTestId('sidebar-unread-chat')).toHaveCount(0)

      await openChat(a2)
      await expect(message(a2, said.toMyself)).toBeVisible({ timeout: 30_000 })
      await expect(badge).toHaveCount(0)
    })

    test('the PC, on again, has every message; a device it removes reads no more of the log', async () => {
      await pc.start(pcEnv())
      const api = await pc.adminRequest()
      await expect
        .poll(() => pcMessages(api), { timeout: 60_000 })
        .toEqual(expect.arrayContaining(Object.values(said).slice(0, 5)))

      // It keeps which of A's devices sent what: the PC's and B's are unread
      // on both, A's three only on the other one.
      const unreadOn = async (device: 'a' | 'a2') => {
        const id = await pages[device].evaluate(() =>
          localStorage.getItem('church-hub:chat-device'),
        )
        const query = new URLSearchParams({
          read: `${GENERAL}:0`,
          device: id as string,
        })
        const res = await chatCall(
          pc.baseURL,
          tokenOfA,
          'GET',
          `/api/chat/rooms?${query}`,
        )
        expect(res.status).toBe(200)
        const rooms = JSON.parse(res.body).data as {
          id: number
          unread: number
        }[]
        return rooms.find((room) => room.id === GENERAL)?.unread
      }
      expect(await unreadOn('a')).toBe(2)
      expect(await unreadOn('a2')).toBe(5)

      expect((await readLog(targets.b)).status).toBe(200)
      const devices = (await (await api.get('/api/sync/cloud/devices')).json())
        .data as { id: string; name: string }[]
      const deviceB = devices.find((device) => device.name === 'E2E chat b')
      expect(deviceB).toBeTruthy()
      const removed = await api.delete(`/api/sync/cloud/devices/${deviceB?.id}`)
      expect(removed.ok()).toBe(true)
      const heldByB = await deviceChatKeys(pages.b, await pcChatKeys(api))

      const sent = await api.post(`/api/chat/rooms/${GENERAL}/messages`, {
        data: { text: said.afterRemoval },
      })
      expect(sent.status()).toBe(201)
      let last: { keyId: string } | undefined
      await expect
        .poll(
          async () => {
            last = (await readLog(targets.a)).messages.at(-1)
            return last?.keyId
          },
          { timeout: 60_000 },
        )
        .not.toBe(heldByB?.current)
      expect(heldByB?.ids).not.toContain(last?.keyId)
      expect([401, 403]).toContain((await readLog(targets.b)).status)
      await api.dispose()
    })

    test('with the switch off, Messages waits for the PC again', async () => {
      await pc.stop()
      await service.runScript('setChatLog.ts', [churchId, 'off'])
      const { a } = pages
      // Within the service's church cache: the page asks again on each start.
      await expect
        .poll(
          async () => {
            await a.reload()
            await waitForApp(a)
            return a
              .getByTestId('church-pc-page-state')
              .waitFor({ timeout: 10_000 })
              .then(
                () => true,
                () => false,
              )
          },
          { timeout: 90_000 },
        )
        .toBe(true)
      await expect(a.getByTestId('chat-page')).toHaveCount(0)
    })
  })
