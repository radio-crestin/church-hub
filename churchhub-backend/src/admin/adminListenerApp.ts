import { Hono } from 'hono'
import { accountsAt } from '../accounts/accountsOf'
import { asGoogleCallback, GOOGLE_CALLBACK_PATH } from '../accounts/googleCallback'
import type { AdminEnv } from './AdminEnv'
import adminApp from './adminApp'
import { renderAdminMetrics } from './adminMetrics'

/**
 * The Node runtime's internal admin listener (ADMIN_PORT, which the cluster
 * keeps internal): the admin panel, as the public bases serve it too, with
 * better-auth's routes (and Google's answer at <its address>/sync/owner/callback)
 * on its own address for the panel's Google sign-in (panelBase), plus GET /metrics, Prometheus counters for the infra's
 * alerts (repeated admin sign-in failures), which no public base serves.
 */
const adminListenerApp = new Hono<AdminEnv>()

adminListenerApp.get('/metrics', (c) =>
  c.text(renderAdminMetrics(), 200, {
    'Content-Type': 'text/plain; version=0.0.4; charset=utf-8',
  })
)
adminListenerApp.all('/accounts/*', (c) =>
  accountsAt(c.env, new URL(c.req.url).origin).handle(c.req.raw)
)
adminListenerApp.get(GOOGLE_CALLBACK_PATH, (c) =>
  accountsAt(c.env, new URL(c.req.url).origin).handle(asGoogleCallback(c.req.raw))
)
adminListenerApp.route('/', adminApp)
adminListenerApp.notFound((c) => c.json({ error: 'Not found' }, 404))

export default adminListenerApp
