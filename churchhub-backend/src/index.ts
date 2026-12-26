import { Hono } from 'hono'
import type { Bindings } from './types'
import {
  createSecurityMiddleware,
  createCorsMiddleware,
} from './middleware/security'
import { requestLogger } from './middleware/requestLogger'
import account from './routes/account'
import apple from './routes/apple'
import auth from './routes/auth'
import backup from './routes/backup'
import churchProfile from './routes/churchProfile'
import churchVideos from './routes/churchVideos'
import deviceRead from './routes/deviceRead'
import feedback from './routes/feedback'
import { runBackupMaintenance } from './backup/runBackupMaintenance'
import health from './routes/health'
import chat from './routes/chat'
import live from './routes/live'
import libraries from './routes/libraries'
import members from './routes/members'
import memberSession from './routes/memberSession'
import sharedScreens from './routes/sharedScreens'
import signIn from './routes/signIn'
import screenLinks from './routes/screenLinks'
import songLinks from './routes/songLinks'
import signal from './routes/signal'
import sync from './routes/sync'
import { notFound, onError } from './appHandlers'
import syncOwner from './routes/syncOwner'

const app = new Hono<{ Bindings: Bindings }>()

// Read from any origin and by any page of the app: its own headers, no CORS list
app.route('/', deviceRead)

// Apply security headers
for (const middleware of createSecurityMiddleware()) {
  app.use('*', middleware)
}

// Apply CORS middleware
app.use('*', createCorsMiddleware())

// Request logging: route patterns only, never raw paths or query strings
app.use('*', requestLogger())

// Mount routes
app.route('/', health)
app.route('/', auth)
app.route('/', signal)
app.route('/', sync)
app.route('/', syncOwner)
app.route('/', signIn)
app.route('/', apple)
app.route('/', account)
app.route('/', libraries)
app.route('/', songLinks)
app.route('/', sharedScreens)
app.route('/', screenLinks)
app.route('/', live)
app.route('/', chat)
app.route('/', churchProfile)
app.route('/', churchVideos)
app.route('/', members)
app.route('/', memberSession)
app.route('/', backup)
app.route('/', feedback)

app.notFound(notFound)
app.onError(onError)

/** Cron triggers (wrangler.toml): the backup service's scheduled upkeep. */
const DAILY_BACKUP_CRON = '43 3 * * *'

export default Object.assign(app, {
  scheduled(event: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(
      runBackupMaintenance(env, { reconcile: event.cron === DAILY_BACKUP_CRON })
    )
  },
})
