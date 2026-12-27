import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import {
  type ChatKeyBundle,
  type CloudChatPayload,
  fromBase64Url,
  importChatKey,
  newChatKey,
  sealCloudChatEntry,
  toBase64Url,
} from '@church-hub/chat-crypto'
import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import type { ChatMessage } from './helpers/chat-api'
import {
  giveDeviceChatKey,
  heldChatKeyIds,
  pcChatKeys,
} from './helpers/chat-keys'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { forwardRequest } from './helpers/forward-request'
import { joinTarget } from './helpers/join-target'
import { mintDevice } from './helpers/mint-device'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import { waitForApp } from './helpers/web-app'
import type { LiveTarget } from '../../server/src/service/live-sync/liveUrl'

/**
 * The church's cloud chat log against those it must not trust (CH-254).
 * The backend and its bucket only ever hold ciphertext; whatever they
 * change, move or replay, a device and the PC refuse it, show nothing of
 * it and log a warning, while a message sealed rightly still shows. A
 * device the PC removed reads nothing new, even when the backend hands it
 * the whole log: what comes after is sealed with a key it never had.
 * With the PC off, a member's message shows under the name the PC lists
 * them by, names no room of its own, and holds no more than the app sends
 * (CH-269); a device the church removes keeps none of its chat, and one
 * joined as someone else sends nothing the one before them left (CH-403).
 * (A public invite carrying no key: chat-key-join.spec.ts.)
 */

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
const pc = new ExtraServer()
const pcEnv = () => ({
  CHURCH_HUB_SYNC_URL: service.url,
  CHURCH_HUB_BACKEND_URL: service.url,
  CHURCH_HUB_SIGNALING_URL: service.url,
  CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
})
const GENERAL = 1
const UNREADABLE = /Chat message seq \d+ can't be read/

type Member = 'a' | 'b'

interface Logged {
  seq: number
  messageId: string
  userId: string | null
  keyId: string
  ciphertext: string
}

const newMessageId = () => crypto.randomUUID().replaceAll('-', '')

/** The same ciphertext with one bit of its last byte turned over. */
function flipped(ciphertext: string): string {
  const bytes = fromBase64Url(ciphertext)
  bytes[bytes.length - 1] ^= 1
  return toBase64Url(bytes)
}

const messagesUrl = (churchId: string) =>
  `${service.url}/chat/churches/${churchId}/messages`

async function readLog({ churchId, token }: LiveTarget) {
  const res = await fetch(`${messagesUrl(churchId)}?after=0`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return {
    status: res.status,
    messages: res.ok ? ((await res.json()).messages as Logged[]) : [],
  }
}

/** The cloud user id the backend knows `target`'s device by. */
async function userIdOf({ churchId, token }: LiveTarget): Promise<string> {
  const res = await fetch(`${service.url}/sync/churches/${churchId}/device`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  expect(res.status).toBe(200)
  return (await res.json()).userId
}

/** Appends an entry to the log as `target`'s device: the backend keeps what it is given. */
async function append(
  { churchId, token }: LiveTarget,
  entry: { messageId: string; keyId: string; ciphertext: string },
) {
  const res = await fetch(messagesUrl(churchId), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(entry),
  })
  return res.status
}

async function pcMessages(api: APIRequestContext): Promise<string[]> {
  const res = await api.get(`/api/chat/rooms/${GENERAL}/messages`)
  expect(res.status()).toBe(200)
  return ((await res.json()).data as ChatMessage[]).map((one) => one.text)
}

const message = (page: Page, text: string) =>
  page.getByTestId('chat-message').filter({ hasText: text })

/**
 * Opens the device's link, then Messages, collecting the page's warnings.
 * Its Messages' address, to open it again.
 */
async function openChat(
  page: Page,
  link: string,
  warnings: string[],
): Promise<string> {
  page.on('console', (entry) => {
    if (entry.type() === 'warning') warnings.push(entry.text())
  })
  await page.goto(link)
  await waitForApp(page)
  await expect(page.locator('html')).toHaveAttribute(
    'data-app-runtime',
    'browser',
  )
  const slug = new URL(page.url()).pathname.split('/')[1]
  const chat = `${publicApp.url}/${slug}/chat`
  await page.goto(chat)
  await waitForApp(page)
  await expect(page.getByTestId('chat-page')).toBeVisible()
  return chat
}

/** Messages opened again (the page may be elsewhere, e.g. on a forged link). */
async function reopenChat(page: Page, chat: string) {
  await page.goto(chat)
  await waitForApp(page)
  await expect(page.getByTestId('chat-page')).toBeVisible()
}

test.describe
  .serial('The cloud chat log against its backend', () => {
    test.setTimeout(300_000)

    const stamp = Date.now()
    const links = { a: '', b: '' }
    const userIds = { a: 0, b: 0 }
    const targets = {} as Record<Member, LiveTarget>
    const names = { a: `E2E Attack A ${stamp}`, b: `E2E Attack B ${stamp}` }
    const pages = {} as Record<Member, Page>
    const contexts = {} as Record<Member, BrowserContext>
    const warnings = { a: [] as string[], b: [] as string[] }
    const chats = { a: '', b: '' }
    const said = {
      pc: `PC before ${stamp}`,
      genuine: `Sealed rightly ${stamp}`,
      tampered: `Changed by the backend ${stamp}`,
      otherChurch: `From another church ${stamp}`,
      moved: `Moved to another id ${stamp}`,
      relabelled: `Relabelled generation ${stamp}`,
      otherGeneration: `Sealed for another generation ${stamp}`,
      forgedSender: `Signed as B by A ${stamp}`,
      typed: `Typed by A ${stamp}`,
      afterRemoval: `After B was removed ${stamp}`,
      held: `Held for the new key ${stamp}`,
    }
    let churchId = ''
    let bundle: ChatKeyBundle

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

    test('the PC links the church, turns its cloud chat on and writes', async () => {
      await pc.start(pcEnv())
      const api = await pc.adminRequest()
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
        const userId = (await user.json()).data.user.id
        userIds[member] = userId
        links[member] = await mintDevice(api, userId, `E2E attack ${member}`)
        targets[member] = await joinTarget(service.url, links[member])
      }
      await service.runScript('setChatLog.ts', [churchId, 'on'])
      await expect
        .poll(async () => (await readLog(targets.a)).status, {
          timeout: 30_000,
        })
        .toBe(200)
      bundle = await pcChatKeys(api)
      const sent = await api.post(`/api/chat/rooms/${GENERAL}/messages`, {
        data: { text: said.pc },
      })
      expect(sent.status()).toBe(201)
      await expect
        .poll(async () => (await readLog(targets.a)).messages.length, {
          timeout: 60_000,
        })
        .toBe(1)
      await api.dispose()
      await pc.stop()
    })

    test('what the backend changes, moves or replays shows nowhere, and is logged', async ({
      browser,
    }) => {
      const current = bundle.keys.find((key) => key.id === bundle.current)
      if (!current) throw new Error('The PC has no current chat key')
      const key = {
        id: current.id,
        cryptoKey: await importChatKey(current, false),
      }
      const userA = await userIdOf(targets.a)
      const userB = await userIdOf(targets.b)
      const payload = (text: string, sender = userA): CloudChatPayload => ({
        v: 1,
        kind: 'message',
        room: GENERAL,
        roomName: 'General',
        text,
        name: names.a,
        sentAt: Date.now(),
        sender,
      })
      const seal = (
        text: string,
        sealer: { id: string; cryptoKey: CryptoKey },
        address: { churchId: string; messageId: string },
        sender?: string,
      ) => sealCloudChatEntry(payload(text, sender), sealer, address)

      // A second generation the device holds, as after a rotation.
      const later = newChatKey()

      const genuineId = newMessageId()
      const genuine = await seal(said.genuine, key, {
        churchId,
        messageId: genuineId,
      })
      const tamperedId = newMessageId()
      const tampered = await seal(said.tampered, key, {
        churchId,
        messageId: tamperedId,
      })
      const otherChurchId = newMessageId()
      const movedFrom = newMessageId()
      const relabelledId = newMessageId()
      const otherGenerationId = newMessageId()
      const forgedSenderId = newMessageId()
      const memberClearId = newMessageId()
      const crafted = [
        { messageId: genuineId, ...genuine },
        {
          messageId: tamperedId,
          keyId: tampered.keyId,
          ciphertext: flipped(tampered.ciphertext),
        },
        // Sealed rightly, but for another church.
        {
          messageId: otherChurchId,
          ...(await seal(said.otherChurch, key, {
            churchId: 'another-church',
            messageId: otherChurchId,
          })),
        },
        // Sealed for one message, listed as another.
        {
          messageId: newMessageId(),
          ...(await seal(said.moved, key, {
            churchId,
            messageId: movedFrom,
          })),
        },
        // Sealed with the current generation, labelled as the later one.
        {
          messageId: relabelledId,
          ...(await seal(said.relabelled, key, {
            churchId,
            messageId: relabelledId,
          })),
          keyId: later.id,
        },
        // Sealed for the later generation, labelled as the current one.
        {
          messageId: otherGenerationId,
          ciphertext: (
            await seal(
              said.otherGeneration,
              { id: later.id, cryptoKey: key.cryptoKey },
              { churchId, messageId: otherGenerationId },
            )
          ).ciphertext,
          keyId: key.id,
        },
        // A's device, naming B as who wrote it.
        {
          messageId: forgedSenderId,
          ...(await seal(
            said.forgedSender,
            key,
            { churchId, messageId: forgedSenderId },
            userB,
          )),
        },
        // A member's device clearing the room: only the PC may.
        {
          messageId: memberClearId,
          ...(await sealCloudChatEntry(
            {
              v: 1,
              kind: 'clear',
              room: GENERAL,
              sentAt: Date.now(),
              before: 1000,
            },
            key,
            { churchId, messageId: memberClearId },
          )),
        },
      ]
      for (const entry of crafted) {
        expect([200, 201]).toContain(await append(targets.a, entry))
      }
      const pcMessage = (await readLog(targets.a)).messages[0]

      contexts.a = await browser.newContext()
      pages.a = await contexts.a.newPage()
      const { a } = pages
      // The backend, in between: it changes the PC's message and lists the
      // genuine one twice.
      await a.route(`${messagesUrl(churchId)}*`, async (route) => {
        if (route.request().method() !== 'GET') return route.continue()
        const response = await route.fetch()
        const body = (await response.json()) as { messages: Logged[] }
        body.messages = body.messages.flatMap((one) => {
          if (one.messageId === pcMessage.messageId) {
            return [{ ...one, ciphertext: flipped(one.ciphertext) }]
          }
          return one.messageId === genuineId ? [one, one] : [one]
        })
        await route.fulfill({ response, json: body })
      })
      chats.a = await openChat(a, links.a, warnings.a)
      await giveDeviceChatKey(a, churchId, later)
      await a.reload()
      await waitForApp(a)

      await expect(message(a, said.genuine)).toHaveCount(1, { timeout: 30_000 })
      for (const text of [
        said.pc,
        said.tampered,
        said.otherChurch,
        said.moved,
        said.relabelled,
        said.otherGeneration,
        said.forgedSender,
      ]) {
        await expect(message(a, text)).toHaveCount(0)
      }
      // The PC's, the changed, the other church's, the moved, both generations'.
      await expect
        .poll(() => new Set(warnings.a.filter((w) => UNREADABLE.test(w))).size)
        .toBeGreaterThanOrEqual(6)
      for (const warning of [
        /replays an earlier one/,
        /refused: its sender isn’t who wrote it/,
        /refused: only the PC clears a room/,
      ]) {
        expect(
          warnings.a.some((w) => warning.test(w)),
          String(warning),
        ).toBe(true)
      }
      expect(warnings.a.join('\n')).not.toContain(said.tampered)
      await a.unrouteAll({ behavior: 'ignoreErrors' })

      // The PC, on again, reads the log as the backend keeps it: its own
      // message and the genuine one, none of the rest.
      await pc.start(pcEnv())
      const api = await pc.adminRequest()
      await expect
        .poll(() => pcMessages(api), { timeout: 60_000 })
        .toContain(said.genuine)
      const onPc = await pcMessages(api)
      for (const text of [
        said.tampered,
        said.otherChurch,
        said.moved,
        said.relabelled,
        said.otherGeneration,
        said.forgedSender,
      ]) {
        expect(onPc).not.toContain(text)
      }
      // The member's clear dropped nothing: the PC's own message stays.
      expect(onPc).toContain(said.pc)
      expect(pc.log).toMatch(UNREADABLE)
      expect(pc.log).toContain('refused: only the PC clears a room')
      expect(pc.log).toContain('refused: its sender isn’t who wrote it')
      await api.dispose()
    })

    test('the bucket holds none of the words, names or rooms; a message typed on a device reaches the PC', async () => {
      const { a } = pages
      await a.reload()
      await waitForApp(a)
      await a.getByTestId('chat-input').fill(said.typed)
      await a.getByTestId('chat-send').click()
      await expect
        .poll(async () => (await readLog(targets.a)).messages.length)
        .toBe(10)
      // Sealed naming its own sender, the PC takes it.
      const api = await pc.adminRequest()
      await expect
        .poll(() => pcMessages(api), { timeout: 60_000 })
        .toContain(said.typed)
      await api.dispose()
      for (const [key, body] of s3.objects) {
        for (const text of Object.values(said)) {
          expect(body.includes(text), `${key} holds “${text}”`).toBe(false)
        }
        if (!key.includes(`chat/${churchId}/`)) continue
        for (const text of [names.a, names.b, 'General']) {
          expect(body.includes(text), `${key} holds “${text}”`).toBe(false)
        }
      }
    })

    test('a link naming another service keeps no key, and never moves a kept church there', async ({
      browser,
    }) => {
      const api = await pc.adminRequest()
      // Another service, passing every request on to the real one: it
      // accepts the token, as an attacker's would, but it isn't a backend
      // this app knows.
      const proxy = createServer((req, res) =>
        forwardRequest(service.url, req, res),
      )
      await new Promise<void>((resolve) =>
        proxy.listen(0, '127.0.0.1', resolve),
      )
      const elsewhere = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`
      const forged = async (name: string) => {
        const link = new URL(await mintDevice(api, userIds.a, name))
        const params = new URLSearchParams(link.hash.slice(1))
        expect(params.get('ck')).toBeTruthy()
        params.set('s', elsewhere)
        link.hash = params.toString()
        return link.toString()
      }

      const context = await browser.newContext()
      const fresh = await context.newPage()
      const freshWarnings: string[] = []
      fresh.on('console', (entry) => {
        if (entry.type() === 'warning') freshWarnings.push(entry.text())
      })
      await fresh.goto(await forged('E2E attack forged'))
      // The PC is off: the app opens on the backend alone.
      await expect(fresh.locator('#loading-screen')).toBeHidden({
        timeout: 60_000,
      })
      await expect
        .poll(() =>
          freshWarnings.some((w) =>
            w.includes('chat keys are kept only from Church Hub’s backend'),
          ),
        )
        .toBe(true)
      expect(await heldChatKeyIds(fresh, churchId)).toBeNull()
      await context.close()

      // A, kept on the app's own backend, opens one: it stays there.
      const { a } = pages
      await a.goto(await forged('E2E attack forged, bound'))
      await a.waitForTimeout(3000)
      const kept = await a.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem('church-hub-church-bindings') ?? '[]',
          ) as {
            churchId: string
            serviceUrl: string
          }[],
      )
      expect(kept.find((one) => one.churchId === churchId)?.serviceUrl).toBe(
        service.url,
      )
      proxy.closeAllConnections()
      proxy.close()
      await api.dispose()
    })

    test('a removed device reads nothing new, even given the whole log', async ({
      browser,
    }) => {
      contexts.b = await browser.newContext()
      pages.b = await contexts.b.newPage()
      const { b } = pages
      await openChat(b, links.b, warnings.b)
      await expect(message(b, said.genuine)).toBeVisible({ timeout: 30_000 })

      const api = await pc.adminRequest()
      const devices = (await (await api.get('/api/sync/cloud/devices')).json())
        .data as { id: string; name: string }[]
      const deviceB = devices.find((device) => device.name === 'E2E attack b')
      expect(deviceB).toBeTruthy()
      expect(
        (await api.delete(`/api/sync/cloud/devices/${deviceB?.id}`)).ok(),
      ).toBe(true)
      const sent = await api.post(`/api/chat/rooms/${GENERAL}/messages`, {
        data: { text: said.afterRemoval },
      })
      expect(sent.status()).toBe(201)
      let last: Logged | undefined
      await expect
        .poll(
          async () => {
            last = (await readLog(targets.a)).messages.at(-1)
            return last?.userId === null && last.seq > 10
          },
          { timeout: 60_000 },
        )
        .toBe(true)
      expect([401, 403]).toContain((await readLog(targets.b)).status)
      expect([401, 403]).toContain(
        await append(targets.b, {
          messageId: newMessageId(),
          keyId: bundle.current,
          ciphertext: 'AAAA',
        }),
      )

      // The backend answers B's device all the same, as it answers A: the
      // church, its read path and the whole log.
      await b.route(`${service.url}/**`, (route) => {
        const headers = route.request().headers()
        if (headers.authorization !== `Bearer ${targets.b.token}`) {
          return route.continue()
        }
        return route.continue({
          headers: { ...headers, authorization: `Bearer ${targets.a.token}` },
        })
      })
      await b.reload()
      // The PC no longer signs B in: the app opens on the backend alone.
      await expect(b.locator('#loading-screen')).toBeHidden({
        timeout: 60_000,
      })
      const held = await heldChatKeyIds(b, churchId)
      expect(held?.ids).not.toContain(last?.keyId)
      await expect
        .poll(
          () =>
            warnings.b.some((w) => w.includes(`No chat key ${last?.keyId}`)),
          { timeout: 60_000 },
        )
        .toBe(true)
      await expect(message(b, said.afterRemoval)).toHaveCount(0)

      // A, still a member but away from the PC since: the PC writes with a
      // key A lacks, so A's messages wait rather than go under the old one.
      const { a } = pages
      const seen = warnings.a.length
      await reopenChat(a, chats.a)
      await expect(a.getByTestId('chat-cloud-key-hint')).toBeVisible({
        timeout: 30_000,
      })
      expect(
        warnings.a
          .slice(seen)
          .some((w) =>
            w.includes(`chat key ${last?.keyId}, which this device lacks`),
          ),
      ).toBe(true)
      const logged = (await readLog(targets.a)).messages.length
      await a.getByTestId('chat-input').fill(said.held)
      await a.getByTestId('chat-send').click()
      await expect(
        message(a, said.held).getByTestId('chat-message-pending'),
      ).toBeVisible()
      // Nothing may be sent: longer than a send and its first retry take.
      await a.waitForTimeout(3000)
      expect((await readLog(targets.a)).messages.length).toBe(logged)
      await api.dispose()
    })
    test('with the PC off, a member shows under the PC’s name for them, makes no room, and sends nothing past the app’s bounds', async () => {
      const api = await pc.adminRequest()
      const member = async (name: string) => {
        const user = await api.post('/api/users', {
          data: { name, permissions: ['chat.use'] },
        })
        expect(user.ok()).toBe(true)
        const link = await mintDevice(
          api,
          (await user.json()).data.user.id,
          name,
        )
        const target = await joinTarget(service.url, link)
        return { target, uuid: await userIdOf(target) }
      }
      const nameC = `E2E Attack C ${stamp}`
      const c = await member(nameC)
      // Who may chat, as the PC lists them: what a device keeps of its answer.
      const listed = await api.get('/api/chat/members')
      expect(listed.status()).toBe(200)
      const members = (await listed.json()).data as {
        uuid: string
        name: string
      }[]
      expect(members).toContainEqual({ uuid: c.uuid, name: nameC })
      // Joined after the device last heard from the PC: not listed there.
      const d = await member(`E2E Attack D ${stamp}`)
      await api.dispose()
      await pc.stop()

      // The generation A's device holds (it hasn't reached the PC since).
      const current = bundle.keys.find((one) => one.id === bundle.current)
      if (!current) throw new Error('The PC has no current chat key')
      const key = {
        id: current.id,
        cryptoKey: await importChatKey(current, false),
      }
      const fakeRoom = `Fake room ${stamp}`
      const text = {
        renamed: `Signed under another name ${stamp}`,
        inFakeRoom: `In a room of its own ${stamp}`,
        tooLong: `Too long ${stamp} ${'x'.repeat(500)}`,
        timeless: `Sent at no time ${stamp}`,
        nameless: `From someone not listed ${stamp}`,
      }
      const post = async (
        from: { target: LiveTarget; uuid: string },
        payload: Partial<Extract<CloudChatPayload, { kind: 'message' }>>,
      ) => {
        const messageId = newMessageId()
        const sealed = await sealCloudChatEntry(
          {
            v: 1,
            kind: 'message',
            room: GENERAL,
            roomName: 'General',
            text: '',
            name: nameC,
            sentAt: Date.now(),
            sender: from.uuid,
            ...payload,
          } as CloudChatPayload,
          key,
          { churchId, messageId },
        )
        expect([200, 201]).toContain(
          await append(from.target, { messageId, ...sealed }),
        )
      }
      await post(c, { text: text.renamed, name: `Pastor ${stamp}` })
      await post(c, { text: text.inFakeRoom, room: 77, roomName: fakeRoom })
      await post(c, { text: text.tooLong })
      await post(c, { text: text.timeless, sentAt: 0 })
      await post(d, { text: text.nameless, name: '' })

      const { a } = pages
      await a.evaluate(
        ({ churchId, members }) =>
          localStorage.setItem(
            `church-hub:chat-members:${churchId}`,
            JSON.stringify(members),
          ),
        { churchId, members },
      )
      const seen = warnings.a.length
      await reopenChat(a, chats.a)
      await expect(message(a, text.renamed)).toBeVisible({ timeout: 30_000 })
      await expect(message(a, text.renamed)).toContainText(nameC)
      await expect(a.getByText(`Pastor ${stamp}`)).toHaveCount(0)
      await expect(message(a, text.nameless)).toContainText('Team member')
      await expect(message(a, text.nameless)).not.toContainText('Control room')
      await expect(a.getByText(fakeRoom)).toHaveCount(0)
      for (const hidden of [text.inFakeRoom, text.tooLong, text.timeless]) {
        await expect(message(a, hidden)).toHaveCount(0)
      }
      const fresh = () => warnings.a.slice(seen)
      await expect
        .poll(() => fresh().filter((w) => UNREADABLE.test(w)).length)
        .toBeGreaterThanOrEqual(2)
      expect(
        fresh().some((w) =>
          w.includes('names its sender otherwise than the PC'),
        ),
      ).toBe(true)
      expect(fresh().join('\n')).not.toContain(text.timeless)

      // The PC, on again, keeps the message under C's name and drops the two
      // past the app's bounds.
      await pc.start(pcEnv())
      const back = await pc.adminRequest()
      await expect
        .poll(
          async () => {
            const res = await back.get(`/api/chat/rooms/${GENERAL}/messages`)
            return ((await res.json()).data as ChatMessage[]).find(
              (one) => one.text === text.renamed,
            )?.senderName
          },
          { timeout: 60_000 },
        )
        .toBe(nameC)
      const onPc = await pcMessages(back)
      expect(onPc).not.toContain(text.tooLong)
      expect(onPc).not.toContain(text.timeless)
      expect(
        pc.log.match(new RegExp(UNREADABLE, 'g'))?.length,
      ).toBeGreaterThanOrEqual(2)
      await back.dispose()
    })
    test('someone else joining on the same device opens the church as themselves, and doesn’t send the message the one before them left waiting', async ({
      browser,
    }) => {
      const api = await pc.adminRequest()
      const linkOf = async (name: string) => {
        const user = await api.post('/api/users', {
          data: { name: `${name} ${stamp}`, permissions: ['chat.use'] },
        })
        const { id } = (await user.json()).data.user
        return mintDevice(api, id, name)
      }
      const [first, second] = [await linkOf('First'), await linkOf('Second')]
      const context = await browser.newContext()
      const page = await context.newPage()
      const send = async (text: string) => {
        await page.getByTestId('chat-input').fill(text)
        await page.getByTestId('chat-send').click()
        await expect(message(page, text)).toBeVisible()
      }

      await openChat(page, first, [])
      await page.route(`${messagesUrl(churchId)}`, (route) =>
        route.request().method() === 'POST' ? route.abort() : route.continue(),
      )
      const left = `Left waiting ${stamp}`
      await send(left)

      await openChat(page, second, [])
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      const own = `From the second ${stamp}`
      await send(own)
      const onPc = async () =>
        (
          (await (await api.get(`/api/chat/rooms/${GENERAL}/messages`)).json())
            .data as ChatMessage[]
        ).map((one) => `${one.senderName}: ${one.text}`)
      await expect
        .poll(onPc, { timeout: 60_000 })
        .toContain(`Second ${stamp}: ${own}`)
      expect((await onPc()).join('\n')).not.toContain(left)
      await expect(message(page, left)).toHaveCount(0)
      await context.close()
      await api.dispose()
    })
    test('a device the church removes keeps none of its chat: no key, no message waiting', async ({
      browser,
    }) => {
      const api = await pc.adminRequest()
      const user = await api.post('/api/users', {
        data: { name: `E2E Attack E ${stamp}`, permissions: ['chat.use'] },
      })
      expect(user.ok()).toBe(true)
      const link = await mintDevice(
        api,
        (await user.json()).data.user.id,
        'E2E attack e',
      )
      const context = await browser.newContext()
      const page = await context.newPage()
      const chat = await openChat(page, link, [])
      await expect
        .poll(() => heldChatKeyIds(page, churchId), { timeout: 30_000 })
        .not.toBeNull()
      // The log takes nothing now: the message waits on the device.
      let sends = 0
      await page.route(`${messagesUrl(churchId)}`, (route) => {
        if (route.request().method() !== 'POST') return route.continue()
        sends += 1
        return route.abort()
      })
      const waiting = `Waiting when E left ${stamp}`
      await page.getByTestId('chat-input').fill(waiting)
      await page.getByTestId('chat-send').click()
      await expect(message(page, waiting)).toBeVisible()
      const outbox = `church-hub:chat-outbox:${churchId}`
      const kept = () =>
        page.evaluate((key) => localStorage.getItem(key), outbox)
      await expect.poll(kept).not.toBeNull()
      // Refused, the send backs off (2 s, then 4 s): no burst of retries.
      const sentBefore = sends
      await page.waitForTimeout(5_000)
      expect(sends - sentBefore).toBeLessThanOrEqual(3)

      const devices = (await (await api.get('/api/sync/cloud/devices')).json())
        .data as { id: string; name: string }[]
      const device = devices.find((one) => one.name === 'E2E attack e')
      expect(device).toBeTruthy()
      expect(
        (await api.delete(`/api/sync/cloud/devices/${device?.id}`)).ok(),
      ).toBe(true)
      await api.dispose()
      // Started again, the app learns it was removed, forgets the church and
      // reloads: a read that meets the reload is asked again.
      const acrossReload =
        <T>(read: () => Promise<T>) =>
        () =>
          read().catch((error: Error) => {
            if (!error.message.includes('Execution context was destroyed')) {
              throw error
            }
            return 'reloading'
          })
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await page.goto(chat)
      await expect.poll(acrossReload(kept), { timeout: 30_000 }).toBeNull()
      await expect
        .poll(
          acrossReload(() => heldChatKeyIds(page, churchId)),
          {
            timeout: 30_000,
          },
        )
        .toBeNull()
      await context.close()
    })
  })
