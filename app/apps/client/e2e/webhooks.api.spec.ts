import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  expectedSignature,
  startWebhookReceiver,
  type WebhookReceiver,
} from './helpers/webhook-receiver'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * Webhooks: their secrets stay on the server, a saved secret is never sent
 * to a new URL, a failing receiver is retried, a deleted webhook takes its
 * deliveries with it, and the API refuses events it doesn't know.
 */

const NAME = 'E2E webhooks API'
const SECRET = 'e2e-webhook-secret-never-returned-0123456789'

let receiver: WebhookReceiver
let songId: number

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
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/songs/${songId}`)
    await receiver.close()
  })

  test('the secret is never in any API output', async ({ request }) => {
    const created = await request.post('/api/webhooks', {
      data: {
        name: NAME,
        url: receiver.url,
        secret: SECRET,
        events: ['song.shown'],
      },
    })
    const createdText = await created.text()
    const { id } = JSON.parse(createdText).data
    const outputs = [
      createdText,
      await (await request.get('/api/webhooks')).text(),
      await (
        await request.put(`/api/webhooks/${id}`, {
          data: { name: `${NAME} 2` },
        })
      ).text(),
      await (await request.post(`/api/webhooks/${id}/test`)).text(),
      await (await request.get(`/api/webhooks/${id}/deliveries`)).text(),
    ]
    for (const output of outputs) expect(output).not.toContain(SECRET)
    expect(JSON.parse(createdText).data).toMatchObject({ hasSecret: true })
    expect(JSON.parse(createdText).data).not.toHaveProperty('secret')

    // It is sealed at rest, too.
    const db = new DatabaseSync(TEST_DB_PATH, { readOnly: true })
    const stored = db
      .prepare('SELECT secret FROM webhooks WHERE id = ?')
      .get(id) as { secret: string }
    db.close()
    expect(stored.secret).not.toContain(SECRET)
    expect(stored.secret).not.toBe('')
  })

  test('a new URL without the secret is refused', async ({ request }) => {
    const { id } = await createWebhook(request)
    const moved = await request.put(`/api/webhooks/${id}`, {
      data: { url: 'http://127.0.0.1:9/elsewhere' },
    })
    expect(moved.status()).toBe(400)
    expect((await moved.json()).error).toMatch(/re-enter the key/i)

    const sameUrl = await request.put(`/api/webhooks/${id}`, {
      data: { name: `${NAME} renamed`, secret: '' },
    })
    expect(sameUrl.status()).toBe(200)
    expect((await sameUrl.json()).data.hasSecret).toBe(true)

    const movedWithSecret = await request.put(`/api/webhooks/${id}`, {
      data: { url: 'http://127.0.0.1:9/elsewhere', secret: 'a-new-secret' },
    })
    expect(movedWithSecret.status()).toBe(200)
  })

  test('a receiver failing twice gets 3 attempts and records ok', async ({
    request,
  }) => {
    test.setTimeout(60_000)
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
      attempts: 3,
    })
    expect(receiver.received).toHaveLength(3)
    const ids = receiver.received.map((r) => r.headers['x-churchhub-delivery'])
    expect(new Set(ids)).toEqual(new Set([delivery.eventId]))
    const last = receiver.received[2]
    expect(last.headers['x-churchhub-signature']).toBe(
      expectedSignature(last.body, SECRET),
    )
  })

  test('deleting a webhook deletes its deliveries', async ({ request }) => {
    const { id } = await createWebhook(request)
    const sent = await request.post(`/api/webhooks/${id}/test`)
    expect((await sent.json()).data).toMatchObject({
      event: 'webhook.test',
      ok: true,
    })
    expect(await deliveries(request, id)).toHaveLength(1)

    expect((await request.delete(`/api/webhooks/${id}`)).status()).toBe(200)
    expect((await request.get(`/api/webhooks/${id}/deliveries`)).status()).toBe(
      404,
    )
    const db = new DatabaseSync(TEST_DB_PATH, { readOnly: true })
    const left = db
      .prepare(
        'SELECT COUNT(*) AS n FROM webhook_deliveries WHERE webhook_id = ?',
      )
      .get(id) as { n: number }
    db.close()
    expect(left.n).toBe(0)
  })

  test('bad input gets a 400 with its reason', async ({ request }) => {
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
    expect(await bad({ name: '  ' })).toMatch(/name/i)
  })

  test('the events come grouped, and the API docs have every route', async ({
    request,
  }) => {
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
    expect(spec.webhooks['live-event'].post.requestBody).toBeTruthy()
    expect(spec.components.schemas.LiveEvent).toBeTruthy()
  })
})
