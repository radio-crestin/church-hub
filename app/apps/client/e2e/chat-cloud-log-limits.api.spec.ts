import { expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { joinTarget } from './helpers/join-target'
import { mintDevice } from './helpers/mint-device'
import { SyncService } from './helpers/sync-service'
import type { LiveTarget } from '../../server/src/service/live-sync/liveUrl'

/**
 * The church's cloud chat log at its limits (T-269): a call without a
 * device token is refused before the backend reads anything for it; on a
 * bucket that answers 404 to a write on a page gone meanwhile (as AWS S3
 * does), a message is only answered stored once it is; and one member
 * sending too much is refused, by the minute and by the day, while the
 * others still send. Each refusal is logged by the backend.
 */

const s3 = new FakeS3()
const service = new SyncService()
const pc = new ExtraServer()
/** Low limits, so a spec reaches them: per member, and per church. */
const LIMITS = {
  SYNC_COMPACT_AFTER: '100000',
  CHAT_USER_RATE_LIMIT_PER_MINUTE: '3',
  CHAT_CHURCH_RATE_LIMIT_PER_MINUTE: '8',
}

type Member = 'a' | 'b'

const messagesUrl = (churchId: string) =>
  `${service.url}/chat/churches/${churchId}/messages`

const newId = () => crypto.randomUUID().replaceAll('-', '')

/** A message as a device sends it; the backend never reads the ciphertext. */
async function append({ churchId, token }: LiveTarget, messageId = newId()) {
  const ciphertext = Buffer.from(crypto.getRandomValues(new Uint8Array(64)))
  const res = await fetch(messagesUrl(churchId), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messageId,
      keyId: 'k1',
      ciphertext: ciphertext.toString('base64url'),
    }),
  })
  return { status: res.status, body: await res.json() }
}

async function listIds({ churchId, token }: LiveTarget): Promise<string[]> {
  const res = await fetch(`${messagesUrl(churchId)}?after=0`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  expect(res.status).toBe(200)
  return ((await res.json()).messages as { messageId: string }[]).map(
    (message) => message.messageId,
  )
}

/** The church's chat log pages on the bucket. */
const chatPages = (churchId: string) =>
  [...s3.objects.keys()].filter((key) => key.includes(`/chat/${churchId}/`))

test.describe
  .serial('The cloud chat log at its limits', () => {
    test.setTimeout(300_000)

    const targets = {} as Record<Member, LiveTarget>
    let churchId = ''
    let slug = ''

    test.beforeAll(async () => {
      await s3.start()
      s3.missingIfMatchIs404 = true
      await service.start(s3.endpoint, LIMITS)
    })

    test.afterAll(async () => {
      test.setTimeout(120_000)
      try {
        await pc.dispose()
      } finally {
        await service.dispose()
        await s3.stop()
      }
    })

    test('the PC links the church, with two members who may chat', async () => {
      await pc.start({
        CHURCH_HUB_SYNC_URL: service.url,
        CHURCH_HUB_BACKEND_URL: service.url,
        CHURCH_HUB_SIGNALING_URL: service.url,
        CHURCH_HUB_PUBLIC_APP_URL: service.url,
      })
      const api = await pc.adminRequest()
      const connected = await api.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      churchId = (await connected.json()).data.churchId
      for (const member of ['a', 'b'] as const) {
        const user = await api.post('/api/users', {
          data: {
            name: `E2E limits ${member} ${Date.now()}`,
            permissions: ['chat.use'],
          },
        })
        expect(user.ok()).toBe(true)
        const userId = (await user.json()).data.user.id
        const link = await mintDevice(api, userId, `E2E limits ${member}`)
        slug ||= new URL(link).pathname.split('/')[1]
        targets[member] = await joinTarget(service.url, link)
      }
      await service.runScript('setChatLog.ts', [churchId, 'on'])
      await expect
        .poll(
          async () =>
            (
              await fetch(`${messagesUrl(churchId)}?after=0`, {
                headers: { Authorization: `Bearer ${targets.a.token}` },
              })
            ).status,
          { timeout: 30_000 },
        )
        .toBe(200)
      await api.dispose()
      await pc.stop()
    })

    test('a call without a device token is refused before anything is read from the bucket', async () => {
      const unknownChurch = 'a'.repeat(16)
      const before = s3.requests.length
      const calls = [
        `${messagesUrl(unknownChurch)}?after=0`,
        `${messagesUrl(churchId)}?after=0`,
        `${service.url}/sync/churches/${unknownChurch}/device`,
        `${service.url}/sync/churches/by-slug/${slug}/device`,
      ]
      for (const url of calls) {
        for (const authorization of [undefined, 'Basic abc', 'Bearer ']) {
          const res = await fetch(url, {
            headers: authorization ? { Authorization: authorization } : {},
          })
          expect(res.status, `${url} with ${authorization}`).toBe(401)
          expect((await res.json()).code).toBe('unauthorized')
        }
      }
      const read = s3.requests
        .slice(before)
        .filter(
          (request) =>
            request.includes(unknownChurch) ||
            request.includes(churchId) ||
            request.includes(slug),
        )
      expect(read).toEqual([])
    })

    test('an append whose page is gone from the bucket is stored before it is answered stored', async () => {
      const first = await append(targets.b)
      expect(first.status).toBe(201)
      // Gone meanwhile, as another replica's clear deletes it, while this
      // one still has the page it read: its write is answered 404.
      for (const key of chatPages(churchId)) s3.objects.delete(key)

      const messageId = newId()
      const second = await append(targets.b, messageId)
      expect(second.status).toBe(201)
      expect(chatPages(churchId)).toHaveLength(1)
      expect(await listIds(targets.a)).toEqual([messageId])
      expect(service.log).toContain(
        '[store] an If-Match write found no object (404): refused, not written',
      )
    })

    test('a member past their messages a minute is refused, and the others still send', async () => {
      const statuses: number[] = []
      for (let sent = 0; sent < 7 && !statuses.includes(429); sent++) {
        const { status, body } = await append(targets.a)
        statuses.push(status)
        if (status === 429) expect(body.code).toBe('rate_limited')
      }
      // The 4th, unless a new minute started meanwhile.
      expect(statuses).toContain(429)
      // Refused ones count nowhere else: past the church's 8, B would be refused.
      for (let more = 0; more < 10; more++) await append(targets.a)
      expect((await append(targets.b)).status).toBe(201)
      expect(service.log).toContain(
        '[chat] a member’s messages a minute over its limit: refused (429)',
      )
      expect(service.log).not.toContain('[chat] a church’s messages over')
    })

    test('a member past their messages a day is refused, and the others still send', async () => {
      await service.dispose()
      await service.start(s3.endpoint, {
        ...LIMITS,
        CHAT_USER_RATE_LIMIT_PER_MINUTE: '100',
        CHAT_USER_RATE_LIMIT_PER_DAY: '2',
      })
      expect((await append(targets.b)).status).toBe(201)
      expect((await append(targets.b)).status).toBe(201)
      const refused = await append(targets.b)
      expect(refused.status).toBe(429)
      expect(refused.body.code).toBe('rate_limited')
      expect((await append(targets.a)).status).toBe(201)
      expect(service.log).toContain(
        '[chat] a member’s messages a day over its limit: refused (429)',
      )
    })
  })
