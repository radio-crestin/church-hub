import { Hono } from 'hono'
import type { AdminEnv } from './AdminEnv'
import adminApp from './adminApp'
import { renderAdminMetrics } from './adminMetrics'

/**
 * The Node runtime's internal admin listener (ADMIN_PORT, which the cluster
 * keeps internal): the admin panel, as the public bases serve it too, plus
 * GET /metrics, Prometheus counters for the infra's alerts (repeated admin
 * sign-in failures), which no public base serves.
 */
const adminListenerApp = new Hono<AdminEnv>()

adminListenerApp.get('/metrics', (c) =>
  c.text(renderAdminMetrics(), 200, {
    'Content-Type': 'text/plain; version=0.0.4; charset=utf-8',
  })
)
adminListenerApp.route('/', adminApp)
adminListenerApp.notFound((c) => c.json({ error: 'Not found' }, 404))

export default adminListenerApp
