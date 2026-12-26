/**
 * churchhub-backend on Node (or Bun): the same Hono app as the Worker, with
 * Redis (or memory, outside production) in place of Cloudflare's KV and rate
 * limiters. Settings come from the environment (README, "Self-hosted (Node)").
 *
 *   node dist/server.mjs        (the container; built by the Dockerfile)
 *   bun src/node/server.ts      (development, the e2e specs)
 */
import { serve } from '@hono/node-server'
import adminApp from '../admin/adminApp'
import adminListenerApp from '../admin/adminListenerApp'
import app from '../index'
import cdn from '../routes/cdn'
import { runBackupMaintenance } from '../backup/runBackupMaintenance'
import { runChatRetention } from '../chat/runChatRetention'
import { runAdminDeviceSweep } from '../sync/members/runAdminDeviceSweep'
import { buildNodeBindings } from './buildNodeBindings'
import { connectRedis } from './connectRedis'
import { createApiApp } from './createApiApp'
import { createCidrMatcher } from './createCidrMatcher'
import { createRedisHub } from './createRedisHub'
import { createRedisOfferBell } from './createRedisOfferBell'
import { createHubFetch } from './createHubFetch'
import { assertProductionSettings } from './assertProductionSettings'
import { createSyncGuard } from './createSyncGuard'
import { startReleasesWorker } from './releases/startReleasesWorker'
import { resolveClientIp } from './resolveClientIp'
import { withClientIp } from './withClientIp'
import type { Bindings } from '../types'

const SHUTDOWN_TIMEOUT_MS = 10_000

const settings = process.env
assertProductionSettings(settings)
const redis = settings.REDIS_URL ? connectRedis(settings.REDIS_URL) : null
if (!redis) {
  console.warn('[server] REDIS_URL is not set: signaling and rate limits live in memory (one replica only)')
}
const hub = redis ? createRedisHub(redis) : undefined
const offerBell = redis ? createRedisOfferBell(redis) : undefined
const bindings = buildNodeBindings(settings, redis, hub, offerBell)
const bindingsFor = createSyncGuard(bindings)
const isTrustedProxy = createCidrMatcher(settings.TRUSTED_PROXY_CIDRS ?? '')
const port = Number(settings.PORT ?? 8787)
const hostname = settings.HOST ?? '0.0.0.0'

type NodeEnv = { incoming: { socket: { remoteAddress?: string } } }

/** Each request with its resolved client address, for one Hono app. */
const serveApp =
  (target: { fetch: (request: Request, env: Bindings) => Response | Promise<Response> }) =>
  (request: Request, nodeEnv: NodeEnv) => {
    const clientIp = resolveClientIp({
      peer: nodeEnv.incoming.socket.remoteAddress ?? 'unknown',
      forwardedFor: request.headers.get('X-Forwarded-For'),
      isTrustedProxy,
    })
    return target.fetch(withClientIp(request, clientIp), bindingsFor())
  }

// The API (with HTTP caching and gzip), the public bucket objects and the admin
// panel (/admin), on every public base (PUBLIC_BASE_URL and its aliases, e.g.
// https://hub.example.org/api and an older host).
const publicApp = createHubFetch({ api: createApiApp(app), cdn, admin: adminApp })
const server = serve({ port, hostname, fetch: serveApp({ fetch: publicApp }) })
console.log(`[server] Church Hub backend listening on http://${hostname}:${port}`)

// The internal admin listener: the panel too (signed in on its own address,
// e.g. http://localhost:8788/admin through a port-forward) and /metrics,
// which no public base serves.
const adminPort = settings.ADMIN_PORT ? Number(settings.ADMIN_PORT) : null
if (adminPort === port) throw new Error('ADMIN_PORT must differ from PORT')
const adminServer = adminPort
  ? serve({
      port: adminPort,
      hostname: settings.ADMIN_HOST ?? '127.0.0.1',
      fetch: serveApp(adminListenerApp),
    })
  : null
if (adminServer) {
  console.log(`[server] admin panel listening on port ${adminPort}`)
}

// Cloud backup upkeep, as Cloudflare's cron triggers do on the Worker.
const HOUR_MS = 60 * 60 * 1000
const maintenance = [
  setInterval(() => void runBackupMaintenance(bindingsFor(), { reconcile: false }), HOUR_MS),
  setInterval(() => void runBackupMaintenance(bindingsFor(), { reconcile: true }), 24 * HOUR_MS),
  // Super admins' devices past their expiry or allowlist lose the read path too.
  setInterval(() => void runAdminDeviceSweep(bindingsFor()), HOUR_MS / 4),
  // Chat messages are kept 90 days.
  setInterval(() => void runChatRetention(bindingsFor()), HOUR_MS),
]
for (const timer of maintenance) timer.unref()

// The app's releases and song sources, copied from GitHub (docs/auto-update.md).
void startReleasesWorker()

function shutdown(): void {
  console.log('[server] shutting down')
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref()
  adminServer?.close()
  // Live states changed in the last moment reach the bucket before the exit.
  const saved = bindings.LIVE_REGISTRY?.flush()
  server.close(() => {
    const quit = redis?.isOpen ? redis.quit() : Promise.resolve()
    Promise.allSettled([saved, quit]).finally(() => process.exit(0))
  })
  // Event streams (live states, shared screens) never end by themselves:
  // once the last live states are saved they are cut, and their clients
  // open them again (on another replica, or on this one restarted).
  void Promise.allSettled([saved]).then(() => {
    if ('closeAllConnections' in server) server.closeAllConnections()
  })
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
