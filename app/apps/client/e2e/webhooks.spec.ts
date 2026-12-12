import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  expectedSignature,
  type ReceivedWebhook,
  startWebhookReceiver,
  type WebhookReceiver,
} from './helpers/webhook-receiver'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * Settings › Webhooks: a webhook set up there receives the events it picks
 * (and only those) as signed JSON POSTs, and Send test shows its delivery
 * under Recent deliveries.
 */

const NAME = 'E2E webhooks UI'
const SECRET = 'e2e-ui-webhook-secret-0123456789abcdef'

let receiver: WebhookReceiver
let songId: number

async function deleteOurWebhooks(request: APIRequestContext) {
  const { data } = await (await request.get('/api/webhooks')).json()
  for (const webhook of data as { id: string; name: string }[]) {
    if (webhook.name.startsWith(NAME)) {
      await request.delete(`/api/webhooks/${webhook.id}`)
    }
  }
}

const events = () =>
  receiver.received.map((r: ReceivedWebhook) => r.headers['x-churchhub-event'])

test.describe('Webhooks settings', () => {
  test.beforeAll(async ({ request }) => {
    receiver = await startWebhookReceiver()
    await deleteOurWebhooks(request)
    await request.post('/api/presentation/stop')
    const created = await request.post('/api/songs', {
      data: {
        title: `E2E Webhook UI Song ${Date.now()}`,
        slides: [
          { content: 'First slide', sortOrder: 0 },
          { content: 'Second slide', sortOrder: 1 },
        ],
      },
    })
    expect(created.status()).toBe(201)
    songId = (await created.json()).data.id
  })

  test.afterAll(async ({ request }) => {
    await deleteOurWebhooks(request)
    await request.post('/api/presentation/stop')
    await request.delete(`/api/songs/${songId}`)
    await receiver.close()
  })

  test('a webhook gets the events it picks, signed, and Send test shows in its deliveries', async ({
    page,
    request,
  }) => {
    await page.goto('/settings/webhooks')
    await expect(page.getByTestId('webhooks-settings-page')).toBeVisible()
    await page
      .getByRole('button', { name: /^(add webhook|adaugă webhook)$/i })
      .click()

    await page.getByTestId('webhook-name').fill(NAME)
    await page.getByTestId('webhook-url').fill(receiver.url)
    await page.getByTestId('webhook-secret').fill(SECRET)
    await page.locator('input[data-event="song.shown"]').check()
    await page.getByRole('button', { name: /^(save|salvează)$/i }).click()

    // Saved: its own page, the URL and the secret no longer shown.
    await expect(page).toHaveURL(/\/settings\/webhooks\/[0-9a-f-]{36}$/)
    await expect(page.getByTestId('webhook-secret')).toHaveValue('')
    await expect(page.getByTestId('webhook-url')).toHaveValue('')
    await expect(page.getByTestId('webhook-url')).toHaveAttribute(
      'placeholder',
      `${new URL(receiver.url).origin}/…`,
    )

    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    await expect.poll(() => receiver.received.length).toBe(1)
    const [shown] = receiver.received
    expect(shown.headers['x-churchhub-event']).toBe('song.shown')
    expect(shown.headers['content-type']).toBe('application/json')
    expect(shown.headers['user-agent']).toBe('ChurchHub-Webhooks/1')
    expect(shown.headers['x-churchhub-signature']).toBe(
      expectedSignature(shown.body, SECRET),
    )
    const payload = JSON.parse(shown.body)
    expect(payload).toMatchObject({
      event: 'song.shown',
      content: { kind: 'song', song: { id: songId, slideIndex: 0 } },
      screen: { isPresenting: true },
    })
    expect(shown.headers['x-churchhub-delivery']).toBe(payload.id)

    // A slide change it didn't pick is not sent.
    const moved = await request.post('/api/presentation/navigate-temporary', {
      data: { direction: 'next', requestTimestamp: Date.now() },
    })
    expect(
      (await moved.json()).data.temporaryContent.data.currentSlideIndex,
    ).toBe(1)

    // A name saved with spaces around it: the server trims it, and the form
    // follows, so nothing is left unsaved and Send test stays available.
    await page.getByTestId('webhook-name').fill(`  ${NAME}  `)
    await page.getByRole('button', { name: /^(save|salvează)$/i }).click()
    await expect(page.getByTestId('webhook-name')).toHaveValue(NAME)
    await expect(page.getByTestId('webhook-test-blocked')).toHaveCount(0)

    const deliveries = page.getByTestId('webhook-deliveries')
    await deliveries
      .getByRole('button', { name: /^(send test|trimite un test)$/i })
      .click()
    await expect(page.getByText(/HTTP 200/).first()).toBeVisible()
    await expect(
      deliveries.locator(
        '[data-testid="webhook-delivery"][data-event="webhook.test"]',
      ),
    ).toBeVisible()
    await expect(
      deliveries.locator(
        '[data-testid="webhook-delivery"][data-event="song.shown"]',
      ),
    ).toBeVisible()

    const testPost = receiver.received.find(
      (r) => r.headers['x-churchhub-event'] === 'webhook.test',
    )
    expect(testPost).toBeTruthy()
    expect(testPost?.headers['x-churchhub-signature']).toBe(
      expectedSignature(testPost?.body ?? '', SECRET),
    )
    expect(events()).not.toContain('song.slide_changed')

    // Listed, with its events and last delivery.
    await page.goto('/settings/webhooks')
    const row = page.getByTestId('webhook-row').filter({ hasText: NAME })
    await expect(row).toContainText(`${new URL(receiver.url).origin}/…`)
    await expect(row).toContainText(/1 (event|eveniment)/)
    await expect(row.getByTestId('webhook-enabled')).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  test('a webhook whose URL must be entered again says so and sends no test', async ({
    page,
    request,
  }) => {
    const created = await request.post('/api/webhooks', {
      data: {
        name: `${NAME} restored`,
        url: receiver.url,
        events: ['song.shown'],
        isEnabled: false,
      },
    })
    const { id } = (await created.json()).data
    // As a restore on another computer leaves it (secretColumns: forget).
    const db = new DatabaseSync(TEST_DB_PATH)
    db.prepare("UPDATE webhooks SET url = '' WHERE id = ?").run(id)
    db.close()

    await page.goto('/settings/webhooks')
    const row = page
      .getByTestId('webhook-row')
      .filter({ hasText: `${NAME} restored` })
    await expect(row).toContainText(
      /off: set up again|oprit: configurează-l din nou/i,
    )
    await expect(row.getByTestId('webhook-enabled')).toBeDisabled()

    await row.getByRole('link').click()
    const deliveries = page.getByTestId('webhook-deliveries')
    await expect(
      deliveries.getByRole('button', {
        name: /^(send test|trimite un test)$/i,
      }),
    ).toBeDisabled()
    await expect(page.getByTestId('webhook-test-blocked')).toBeVisible()
  })
})
