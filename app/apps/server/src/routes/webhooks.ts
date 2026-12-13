import { requirePermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import { SecretDestinationChangedError } from '../service/secret-store'
import type { Permission } from '../service/users'
import {
  deleteWebhook,
  getWebhook,
  InvalidWebhookError,
  listWebhookDeliveries,
  listWebhooks,
  sendWebhookTest,
  toWebhookView,
  upsertWebhook,
  WEBHOOK_EVENT_GROUPS,
  type WebhookInput,
} from '../service/webhooks'

type HandleCors = (req: Request, res: Response) => Response

const WEBHOOK_PATH = /^\/api\/webhooks\/([\w-]+)$/
const TEST_PATH = /^\/api\/webhooks\/([\w-]+)\/test$/
const DELIVERIES_PATH = /^\/api\/webhooks\/([\w-]+)\/deliveries$/

/** A save the client can fix: a bad field, or a new URL without the secret. */
const isInputError = (error: unknown): error is Error =>
  error instanceof InvalidWebhookError ||
  error instanceof SecretDestinationChangedError

/**
 * Webhooks: live events POSTed to the URLs set up in Settings › Webhooks.
 *
 * - GET    /api/webhooks                  every webhook, its URL masked, no secret (settings.edit)
 * - POST   /api/webhooks                  add one `{ name, url, secret?, events, isEnabled? }` (settings.edit)
 * - GET    /api/webhooks/events           the event names, grouped (settings.view)
 * - PUT    /api/webhooks/:id              change one; fields left out are kept (settings.edit)
 * - DELETE /api/webhooks/:id              delete one and its deliveries (settings.edit)
 * - POST   /api/webhooks/:id/test         send it `webhook.test`, return the delivery (settings.edit)
 * - GET    /api/webhooks/:id/deliveries   its last 20 deliveries, newest first (settings.edit)
 *
 * Reading needs settings.edit too: a webhook's URL is a secret (it carries
 * its token), and so is what its deliveries say about the church's network.
 */
export async function handleWebhookRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  context: RequestContext | null,
): Promise<Response | null> {
  const { pathname } = url
  if (pathname !== '/api/webhooks' && !pathname.startsWith('/api/webhooks/')) {
    return null
  }

  const respond = (status: number, payload: unknown): Response =>
    handleCors(
      req,
      new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
  const deny = (permission: Permission): Response | null => {
    if (!context) return respond(401, { error: 'Unauthorized' })
    const denied = requirePermission(permission)(context)
    return denied ? handleCors(req, denied) : null
  }
  const readInput = async (): Promise<Partial<WebhookInput>> =>
    ((await req.json().catch(() => null)) ?? {}) as Partial<WebhookInput>
  /**
   * Adds a webhook (no id) or changes one; a field the client can fix
   * answers 400 with its message. The body is read first, then the stored
   * webhook and the save follow with no await between them, so a slow
   * request can't write back a URL or secret changed meanwhile.
   */
  const save = async (id?: string) => {
    const input = await readInput()
    const stored = id ? getWebhook(id) : null
    if (id && !stored) return notFound()
    try {
      const saved = upsertWebhook(input, stored)
      return respond(stored ? 200 : 201, { data: toWebhookView(saved) })
    } catch (error) {
      if (isInputError(error)) return respond(400, { error: error.message })
      throw error
    }
  }
  const notFound = () => respond(404, { error: 'Webhook not found' })

  if (pathname === '/api/webhooks') {
    if (req.method === 'GET') {
      const denied = deny('settings.edit')
      if (denied) return denied
      return respond(200, { data: listWebhooks().map(toWebhookView) })
    }
    if (req.method === 'POST') {
      const denied = deny('settings.edit')
      if (denied) return denied
      return save()
    }
    return null
  }

  if (pathname === '/api/webhooks/events' && req.method === 'GET') {
    const denied = deny('settings.view')
    if (denied) return denied
    return respond(200, { data: WEBHOOK_EVENT_GROUPS })
  }

  const testId = TEST_PATH.exec(pathname)?.[1]
  if (testId && req.method === 'POST') {
    const denied = deny('settings.edit')
    if (denied) return denied
    const webhook = getWebhook(testId)
    if (!webhook) return notFound()
    if (!webhook.url) {
      return respond(400, {
        error: 'This webhook has no URL: enter it again, then send a test',
      })
    }
    return respond(200, { data: await sendWebhookTest(testId) })
  }

  const deliveriesId = DELIVERIES_PATH.exec(pathname)?.[1]
  if (deliveriesId && req.method === 'GET') {
    const denied = deny('settings.edit')
    if (denied) return denied
    if (!getWebhook(deliveriesId)) return notFound()
    return respond(200, { data: listWebhookDeliveries(deliveriesId) })
  }

  const id = WEBHOOK_PATH.exec(pathname)?.[1]
  if (id && req.method === 'PUT') {
    const denied = deny('settings.edit')
    if (denied) return denied
    return save(id)
  }
  if (id && req.method === 'DELETE') {
    const denied = deny('settings.edit')
    if (denied) return denied
    return deleteWebhook(id)
      ? respond(200, { data: { success: true } })
      : notFound()
  }

  return null
}
