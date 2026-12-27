import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { openSealed, SEALED } from './helpers/sealed-secrets'
import {
  expectedSignature,
  startWebhookReceiver,
  type WebhookReceiver,
} from './helpers/webhook-receiver'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * Webhooks: a webhook's URL is a secret like its signing secret (Slack and
 * Zapier URLs carry their token): both are sealed at rest, never in any API
 * output or a backup's plain bytes, and a saved secret never signs for a new
 * URL. Link-local addresses (cloud metadata) are refused. A failing receiver
 * is retried; failures come back as categories, never a network error's
 * text. A deleted webhook takes its deliveries with it.
 */

const NAME = 'E2E webhooks API'
const SECRET = 'e2e-webhook-secret-never-returned-0123456789'
const TOKEN = 'e2e-url-token-never-returned-0123456789'
const PASSWORD = 'e2e-url-password-never-returned'

let receiver: WebhookReceiver
let songId: number

/** The receiver's URL with a token in the query and a user:password. */
const tokenUrl = () =>
  receiver.url.replace('://', `://church:${PASSWORD}@`) + `?token=${TOKEN}`

async function createWebhook(
  request: APIRequestContext,
  input: Record<string, unknown> = {},
) {
  const response = await request.post('/api/webhooks', {
    data: {
      name: NAME,
      url: receiver.url,
      secret: SECRET,
      events: ['song.shown'],
      ...input,
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data as { id: string }
}

async function deleteOurWebhooks(request: APIRequestContext) {
  const { data } = await (await request.get('/api/webhooks')).json()
  for (const webhook of data as { id: string; name: string }[]) {
    if (webhook.name.startsWith(NAME)) {
      await request.delete(`/api/webhooks/${webhook.id}`)
    }
  }
}

const deliveries = async (request: APIRequestContext, id: string) =>
  (await (await request.get(`/api/webhooks/${id}/deliveries`)).json()).data

const storedColumn = (id: string, column: 'url' | 'secret') => {
  const db = new DatabaseSync(TEST_DB_PATH, { readOnly: true })
  const row = db
    .prepare(`SELECT ${column} AS value FROM webhooks WHERE id = ?`)
    .get(id) as { value: string }
  db.close()
  return row.value
}

/** Which of `values` a file's bytes hold in plain text. */
const plainIn = (path: string, values: string[]) => {
  const bytes = readFileSync(path)
  return values.filter((value) => bytes.includes(Buffer.from(value)))
}

test.describe('Webhooks API', () => {
  test.beforeAll(async ({ request }) => {
    receiver = await startWebhookReceiver()
    await deleteOurWebhooks(request)
    const created = await request.post('/api/songs', {
      data: {
        title: `E2E Webhook Song ${Date.now()}`,
        slides: [{ content: 'Only slide', sortOrder: 0 }],
      },
    })
    expect(created.status()).toBe(201)
    songId = (await created.json()).data.id
  })

  test.afterEach(async ({ request }) => {
    await deleteOurWebhooks(request)
    await request.post('/api/presentation/stop')
    receiver.planAnswers()
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/songs/${songId}`)
    await receiver.close()
  })

  test("a webhook's URL and secret are never shown, used as typed, asked again for a new URL; bad input is refused", async ({
    request,
  }) => {
    await test.step('a URL with a token works, and neither it nor the secret is ever shown', async () => {
      const created = await request.post('/api/webhooks', {
        data: {
          name: NAME,
          url: tokenUrl(),
          secret: SECRET,
          events: ['song.shown'],
        },
      })
      expect(created.status()).toBe(201)
      const createdText = await created.text()
      const { id } = JSON.parse(createdText).data
      receiver.received.length = 0
      const sent = await request.post(`/api/webhooks/${id}/test`)
      const outputs = [
        createdText,
        await sent.text(),
        await (await request.get('/api/webhooks')).text(),
        await (
          await request.put(`/api/webhooks/${id}`, {
            data: { name: `${NAME} 2` },
          })
        ).text(),
        await (await request.get(`/api/webhooks/${id}/deliveries`)).text(),
      ]
      for (const output of outputs) {
        for (const secret of [SECRET, TOKEN, PASSWORD]) {
          expect(output).not.toContain(secret)
        }
      }
      expect(JSON.parse(createdText).data).toMatchObject({
        maskedUrl: `${new URL(receiver.url).origin}/…`,
        hasUrl: true,
        hasSecret: true,
      })
      expect(JSON.parse(createdText).data).not.toHaveProperty('url')
      expect(JSON.parse(createdText).data).not.toHaveProperty('secret')

      // It went to the URL as saved, token and all.
      expect(JSON.parse(await sent.text()).data).toMatchObject({ ok: true })
      expect(receiver.received.at(-1)?.path).toBe(`/hook?token=${TOKEN}`)

      // Sealed at rest, each to its own row and column.
      for (const [column, plain] of [
        ['url', tokenUrl()],
        ['secret', SECRET],
      ] as const) {
        const stored = storedColumn(id, column)
        expect(stored, column).toMatch(SEALED)
        expect(
          openSealed(TEST_DB_PATH, stored, `webhooks.${column}:${id}`),
        ).toBe(plain)
      }
      const dataDir = dirname(TEST_DB_PATH)
      for (const file of readdirSync(dataDir).filter((f) =>
        /^app\.db/.test(f),
      )) {
        expect(plainIn(join(dataDir, file), [TOKEN, PASSWORD, SECRET])).toEqual(
          [],
        )
      }

      // A backup on this computer keeps them sealed too.
      const backup = join(dataDir, `e2e-webhooks-export-${Date.now()}.db`)
      const exported = await request.post('/api/database/export', {
        data: { destinationPath: backup },
      })
      expect(exported.ok()).toBe(true)
      try {
        expect(plainIn(backup, [TOKEN, PASSWORD, SECRET])).toEqual([])
      } finally {
        rmSync(backup, { force: true })
      }
    })
    await test.step('a name is dialled at the address it was checked at, under its own Host', async () => {
      await deleteOurWebhooks(request)
      await request.post('/api/presentation/stop')
      receiver.planAnswers()
      // localhost resolves to ::1 and 127.0.0.1; the receiver listens on the
      // second only, so the first is refused and the next address tried.
      const { port } = new URL(receiver.url)
      const { id } = await createWebhook(request, {
        url: `http://localhost:${port}/hook`,
      })
      receiver.received.length = 0
      const sent = await request.post(`/api/webhooks/${id}/test`)
      expect((await sent.json()).data).toMatchObject({
        ok: true,
        statusCode: 200,
      })
      expect(receiver.received.at(-1)?.headers.host).toBe(`localhost:${port}`)
    })
    await test.step('a new URL needs the secret again; an empty one keeps the saved URL', async () => {
      await deleteOurWebhooks(request)
      await request.post('/api/presentation/stop')
      receiver.planAnswers()
      const { id } = await createWebhook(request)
      const moved = await request.put(`/api/webhooks/${id}`, {
        data: { url: 'http://127.0.0.1:9/elsewhere' },
      })
      expect(moved.status()).toBe(400)
      expect((await moved.json()).error).toMatch(/re-enter the key/i)

      const kept = await request.put(`/api/webhooks/${id}`, {
        data: { name: `${NAME} renamed`, url: '', secret: '' },
      })
      expect(kept.status()).toBe(200)
      expect((await kept.json()).data).toMatchObject({
        hasUrl: true,
        hasSecret: true,
      })
      expect(
        openSealed(TEST_DB_PATH, storedColumn(id, 'url'), `webhooks.url:${id}`),
      ).toBe(receiver.url)

      const movedWithSecret = await request.put(`/api/webhooks/${id}`, {
        data: { url: 'http://127.0.0.1:9/elsewhere', secret: 'a-new-secret' },
      })
      expect(movedWithSecret.status()).toBe(200)
      expect((await movedWithSecret.json()).data.maskedUrl).toBe(
        'http://127.0.0.1:9/…',
      )
    })
    await test.step('the secret is used exactly as typed, spaces and all', async () => {
      await deleteOurWebhooks(request)
      await request.post('/api/presentation/stop')
      receiver.planAnswers()
      const padded = '  e2e padded secret  '
      const { id } = await createWebhook(request, { secret: padded })
      receiver.received.length = 0
      const sent = await request.post(`/api/webhooks/${id}/test`)
      expect((await sent.json()).data).toMatchObject({ ok: true })
      const [got] = receiver.received
      expect(got.headers['x-churchhub-signature']).toBe(
        expectedSignature(got.body, padded),
      )
      expect(
        openSealed(
          TEST_DB_PATH,
          storedColumn(id, 'secret'),
          `webhooks.secret:${id}`,
        ),
      ).toBe(padded)
    })
    await test.step('bad input gets a 400 with its reason', async () => {
      await deleteOurWebhooks(request)
      await request.post('/api/presentation/stop')
      receiver.planAnswers()
      const bad = async (input: Record<string, unknown>) => {
        const response = await request.post('/api/webhooks', {
          data: {
            name: NAME,
            url: receiver.url,
            events: ['song.shown'],
            ...input,
          },
        })
        expect(response.status()).toBe(400)
        return (await response.json()).error as string
      }
      expect(await bad({ events: ['song.shown', 'song.sung'] })).toMatch(
        /unknown events: song\.sung/i,
      )
      expect(await bad({ events: [] })).toMatch(/at least one event/i)
      expect(await bad({ url: 'ftp://example.com/hook' })).toMatch(/http/i)
      expect(await bad({ url: '' })).toMatch(/url is required/i)
      expect(await bad({ name: '  ' })).toMatch(/name/i)
      // Link-local (cloud metadata), in every spelling.
      for (const url of [
        'http://169.254.169.254/latest/meta-data',
        'http://2852039166/latest/meta-data',
        'http://[fe80::1]/hook',
        'http://[::ffff:169.254.169.254]/hook',
      ]) {
        expect(await bad({ url }), url).toMatch(/link-local/i)
      }
    })
  })

  test('deliveries retry with the webhook as saved, stop when it is off, and fail by category', async ({
    request,
  }) => {
    await test.step('a receiver failing twice gets 3 attempts and records ok', async () => {
      test.setTimeout(180_000)
      const { id } = await createWebhook(request)
      receiver.received.length = 0
      receiver.planAnswers(500, 500)

      await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })

      await expect
        .poll(() => deliveries(request, id), { timeout: 20_000 })
        .toHaveLength(1)
      const [delivery] = await deliveries(request, id)
      expect(delivery).toMatchObject({
        event: 'song.shown',
        ok: true,
        statusCode: 200,
        error: null,
        attempts: 3,
      })
      expect(receiver.received).toHaveLength(3)
      const ids = receiver.received.map(
        (r) => r.headers['x-churchhub-delivery'],
      )
      expect(new Set(ids)).toEqual(new Set([delivery.eventId]))
      const last = receiver.received[2]
      expect(last.headers['x-churchhub-signature']).toBe(
        expectedSignature(last.body, SECRET),
      )
      expect(JSON.parse(last.body)).toMatchObject({
        version: 1,
        id: delivery.eventId,
        event: 'song.shown',
      })
    })
    await test.step('each retry uses the webhook as saved then: a new URL and secret at once', async () => {
      await deleteOurWebhooks(request)
      await request.post('/api/presentation/stop')
      receiver.planAnswers()
      test.setTimeout(180_000)
      const second = await startWebhookReceiver()
      try {
        const { id } = await createWebhook(request)
        receiver.received.length = 0
        receiver.planAnswers(500, 500)
        await request.post('/api/presentation/temporary-song', {
          data: { songId, slideIndex: 0 },
        })
        // Attempts 1 and 2 failed; attempt 3 comes 5 s later.
        await expect.poll(() => receiver.received.length).toBe(2)
        const moved = await request.put(`/api/webhooks/${id}`, {
          data: { url: second.url, secret: 'rotated-secret' },
        })
        expect(moved.status()).toBe(200)

        await expect
          .poll(() => deliveries(request, id), { timeout: 20_000 })
          .toHaveLength(1)
        expect((await deliveries(request, id))[0]).toMatchObject({
          ok: true,
          attempts: 3,
        })
        expect(receiver.received).toHaveLength(2)
        expect(second.received).toHaveLength(1)
        const [retried] = second.received
        expect(retried.headers['x-churchhub-signature']).toBe(
          expectedSignature(retried.body, 'rotated-secret'),
        )
      } finally {
        await second.close()
      }
    })
    await test.step('a webhook turned off between retries gets no more of them', async () => {
      await deleteOurWebhooks(request)
      await request.post('/api/presentation/stop')
      receiver.planAnswers()
      test.setTimeout(180_000)
      const { id } = await createWebhook(request)
      receiver.received.length = 0
      receiver.planAnswers(500, 500, 500)
      await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
      await expect.poll(() => receiver.received.length).toBe(2)
      const off = await request.put(`/api/webhooks/${id}`, {
        data: { isEnabled: false },
      })
      expect(off.status()).toBe(200)

      await expect
        .poll(() => deliveries(request, id), { timeout: 20_000 })
        .toHaveLength(1)
      expect((await deliveries(request, id))[0]).toMatchObject({
        ok: false,
        statusCode: 500,
        attempts: 2,
      })
      expect(receiver.received).toHaveLength(2)
    })
    await test.step('a failed delivery says why as a category, never the network error', async () => {
      await deleteOurWebhooks(request)
      await request.post('/api/presentation/stop')
      receiver.planAnswers()
      const tried = async (url: string) => {
        const { id } = await createWebhook(request, { url, secret: '' })
        const response = await request.post(`/api/webhooks/${id}/test`)
        const text = await response.text()
        expect(text).not.toMatch(
          /ECONN|ENOTFOUND|getaddrinfo|Unable to connect/i,
        )
        return JSON.parse(text).data
      }
      expect(await tried('http://127.0.0.1:9/closed')).toMatchObject({
        ok: false,
        statusCode: null,
        error: 'connection_refused',
        attempts: 1,
      })
      expect(await tried('http://e2e-no-such-host.invalid/hook')).toMatchObject(
        {
          ok: false,
          statusCode: null,
          error: 'dns_not_found',
        },
      )
      receiver.planAnswers(404)
      expect(await tried(receiver.url)).toMatchObject({
        ok: false,
        statusCode: 404,
        error: null,
      })
    })
  })

  test('a webhook without a URL sends nothing; deleting one deletes its deliveries; every route is documented', async ({
    request,
  }) => {
    await test.step('a webhook without a URL sends nothing, and its test says why', async () => {
      const { id } = await createWebhook(request)
      // As a restore on another computer leaves it: a URL sealed with a data
      // key this computer doesn't have reads as none. Left on, to show
      // dispatch skips it anyway.
      const db = new DatabaseSync(TEST_DB_PATH)
      db.prepare(
        "UPDATE webhooks SET url = 'enc:v1:another-computer:AAAA:BBBB' WHERE id = ?",
      ).run(id)
      db.close()

      const listed = (
        await (await request.get('/api/webhooks')).json()
      ).data.find((w: { id: string }) => w.id === id)
      expect(listed).toMatchObject({
        hasUrl: false,
        maskedUrl: null,
        isEnabled: true,
      })
      const sent = await request.post(`/api/webhooks/${id}/test`)
      expect(sent.status()).toBe(400)
      expect((await sent.json()).error).toMatch(/no URL/i)

      receiver.received.length = 0
      const shown = await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
      expect(shown.ok()).toBe(true)
      // Nothing may be sent: longer than a delivery takes.
      await new Promise((resolve) => setTimeout(resolve, 1500))
      expect(await deliveries(request, id)).toEqual([])
      expect(receiver.received).toEqual([])
    })
    await test.step('deleting a webhook deletes its deliveries', async () => {
      await deleteOurWebhooks(request)
      await request.post('/api/presentation/stop')
      receiver.planAnswers()
      const { id } = await createWebhook(request)
      const sent = await request.post(`/api/webhooks/${id}/test`)
      expect((await sent.json()).data).toMatchObject({
        event: 'webhook.test',
        ok: true,
      })
      expect(await deliveries(request, id)).toHaveLength(1)

      expect((await request.delete(`/api/webhooks/${id}`)).status()).toBe(200)
      expect(
        (await request.get(`/api/webhooks/${id}/deliveries`)).status(),
      ).toBe(404)
      const db = new DatabaseSync(TEST_DB_PATH, { readOnly: true })
      const left = db
        .prepare(
          'SELECT COUNT(*) AS n FROM webhook_deliveries WHERE webhook_id = ?',
        )
        .get(id) as { n: number }
      db.close()
      expect(left.n).toBe(0)
    })
    await test.step('the events come grouped, and the API docs have every route and the payload', async () => {
      await deleteOurWebhooks(request)
      await request.post('/api/presentation/stop')
      receiver.planAnswers()
      const { data: groups } = await (
        await request.get('/api/webhooks/events')
      ).json()
      expect(groups.map((g: { id: string }) => g.id)).toEqual([
        'livestream',
        'presentation',
        'obs',
      ])
      expect(groups[0].events).toContain('stream.started')
      expect(groups[1].events).toContain('song.shown')
      expect(groups[2].events).toEqual(['obs.scene_changed'])

      const spec = await (await request.get('/api/openapi.json')).json()
      expect(spec.paths['/api/webhooks'].post.requestBody).toBeTruthy()
      expect(spec.paths['/api/webhooks/{id}'].put).toBeTruthy()
      expect(spec.paths['/api/webhooks/{id}/test'].post).toBeTruthy()
      expect(spec.paths['/api/webhooks/{id}/deliveries'].get).toBeTruthy()
      expect(spec.paths['/api/webhooks/events'].get).toBeTruthy()
      const payload = spec.webhooks['live-event'].post
      expect(payload.requestBody).toBeTruthy()
      expect(payload.parameters.map((p: { name: string }) => p.name)).toEqual(
        expect.arrayContaining([
          'X-ChurchHub-Event',
          'X-ChurchHub-Delivery',
          'X-ChurchHub-Signature',
        ]),
      )
      expect(spec.components.schemas.LiveEvent.required).toContain('version')
    })
  })
})
