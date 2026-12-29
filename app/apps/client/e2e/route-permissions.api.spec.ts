import { type APIRequestContext, expect, test } from '@playwright/test'

import { lanBaseUrl } from './helpers/lan-address'
import { rawRequest } from './helpers/raw-request'

/**
 * Every route checks its permission. For each route group: without a session
 * (a device on the network) it answers 401; a user without the permission,
 * 403; this machine's windows without a session (projector screens: *.view
 * only) can read but not change anything. A user with just the permission
 * gets through, on routes that are safe to call on a test server; routes
 * marked `admin` need a super admin.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

type Need = string | string[] | 'admin'

interface RouteCase {
  method: string
  path: string
  need: Need
  body?: unknown
  /** Calling it as permitted changes nothing that matters on a test server. */
  safe?: boolean
}

/** A page's reads: its own permission, or the settings with its setup. */
const READ_LIVESTREAM = ['livestream.use', 'settings.view']
const READ_LIVE_TRANSLATION = ['live_translation.use', 'settings.view']
/** Running it: its own permission, or the control room. */
const RUN_LIVESTREAM = ['livestream.use', 'control_room.control']
const RUN_LIVE_TRANSLATION = ['live_translation.use', 'control_room.control']

const LIVESTREAM: RouteCase[] = [
  {
    method: 'GET',
    path: '/api/livestream/youtube/status',
    need: READ_LIVESTREAM,
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/livestream/youtube/config',
    need: READ_LIVESTREAM,
    safe: true,
  },
  {
    method: 'PUT',
    path: '/api/livestream/youtube/config',
    need: 'settings.edit',
    body: {},
  },
  {
    method: 'POST',
    path: '/api/livestream/youtube/sign-in',
    need: 'settings.edit',
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/livestream/youtube/tokens',
    need: 'settings.view',
    body: {},
  },
  {
    method: 'DELETE',
    path: '/api/livestream/youtube/logout',
    need: 'settings.edit',
  },
  {
    method: 'POST',
    path: '/api/livestream/youtube/broadcast',
    need: RUN_LIVESTREAM,
    body: {},
  },
  {
    method: 'PUT',
    path: '/api/livestream/youtube/broadcast/x/end',
    need: RUN_LIVESTREAM,
  },
  {
    method: 'GET',
    path: '/api/livestream/obs/status',
    need: READ_LIVESTREAM,
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/livestream/obs/scenes',
    need: READ_LIVESTREAM,
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/livestream/obs/connect',
    need: RUN_LIVESTREAM,
  },
  {
    method: 'POST',
    path: '/api/livestream/obs/disconnect',
    need: RUN_LIVESTREAM,
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/livestream/obs/scene/Main',
    need: RUN_LIVESTREAM,
  },
  {
    method: 'POST',
    path: '/api/livestream/obs/stream/start',
    need: RUN_LIVESTREAM,
  },
  {
    method: 'POST',
    path: '/api/livestream/obs/stream/stop',
    need: RUN_LIVESTREAM,
  },
  {
    method: 'PUT',
    path: '/api/livestream/obs/config',
    need: 'settings.edit',
    body: {},
  },
  {
    method: 'POST',
    path: '/api/livestream/obs/scenes',
    need: 'settings.edit',
    body: {},
  },
  {
    method: 'PUT',
    path: '/api/livestream/obs/scene-automation',
    need: 'settings.edit',
    body: {},
  },
]

const LIVE_TRANSLATION: RouteCase[] = [
  {
    method: 'GET',
    path: '/api/live-translation/state',
    need: READ_LIVE_TRANSLATION,
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/live-translation/settings',
    need: READ_LIVE_TRANSLATION,
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/live-translation/stream-info',
    need: READ_LIVE_TRANSLATION,
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/live-translation/start',
    need: RUN_LIVE_TRANSLATION,
    body: {},
  },
  {
    method: 'POST',
    path: '/api/live-translation/stop',
    need: RUN_LIVE_TRANSLATION,
  },
  {
    method: 'POST',
    path: '/api/live-translation/clear',
    need: RUN_LIVE_TRANSLATION,
    safe: true,
  },
  {
    method: 'PUT',
    path: '/api/live-translation/settings',
    need: 'settings.edit',
    body: {},
  },
  {
    method: 'POST',
    path: '/api/live-translation/stream-secret/reset',
    need: 'settings.edit',
    safe: true,
  },
]

const MUSIC: RouteCase[] = [
  {
    method: 'GET',
    path: '/api/music/folders',
    need: 'music.use',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/music/playlists',
    need: 'music.use',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/music/player/status',
    need: 'music.use',
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/music/folders',
    need: 'settings.edit',
    body: {},
  },
  {
    method: 'POST',
    path: '/api/music/playlists',
    need: 'music.use',
    body: {},
  },
  {
    method: 'DELETE',
    path: '/api/music/playlists/999999',
    need: 'music.use',
    safe: true,
  },
]

const MIDI: RouteCase[] = [
  {
    method: 'GET',
    path: '/api/midi/status',
    need: 'settings.view',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/midi/devices',
    need: 'settings.view',
    safe: true,
  },
  // Connecting the controller: presenters do it at start, so either works.
  {
    method: 'POST',
    path: '/api/midi/disconnect',
    need: ['control_room.control', 'settings.edit'],
    safe: true,
  },
]

const MIXING: RouteCase[] = [
  {
    method: 'GET',
    path: '/api/mixing/status',
    need: 'mixing.view',
    safe: true,
  },
  // Answers 409 while no console is connected: still past the permission.
  { method: 'GET', path: '/api/mixing/state', need: 'mixing.view', safe: true },
  // Every page's sidebar asks it; it names the recording and its files.
  {
    method: 'GET',
    path: '/api/mixing/playback',
    need: 'mixing.view',
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/mixing/apply',
    need: 'mixing.control',
    body: { changes: [] },
    safe: true,
  },
  { method: 'POST', path: '/api/mixing/discover', need: 'mixing.setup' },
  { method: 'POST', path: '/api/mixing/connect', need: 'mixing.setup' },
  {
    method: 'POST',
    path: '/api/mixing/disconnect',
    need: 'mixing.setup',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/mixing/changes',
    need: 'mixing.view',
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/mixing/changes/999999/undo',
    need: 'mixing.control',
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/mixing/changes/groups/e2e-none/undo',
    need: 'mixing.control',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/mixing/safety',
    need: 'mixing.view',
    safe: true,
  },
  {
    method: 'PUT',
    path: '/api/mixing/safety',
    need: 'mixing.setup',
    body: {},
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/mixing/test/apply-tracked',
    need: 'mixing.control',
    body: {},
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/mixing/agents/status',
    need: 'mixing.setup',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/mixing/agents/permissions',
    need: 'mixing.setup',
    safe: true,
  },
  // An administrator's: past the permission, an empty change changes nothing.
  {
    method: 'PUT',
    path: '/api/mixing/agents/permissions',
    need: 'admin',
    body: {},
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/mixing/agents/thinking',
    need: 'mixing.setup',
    safe: true,
  },
  {
    method: 'PUT',
    path: '/api/mixing/agents/thinking',
    need: 'admin',
    body: {},
    safe: true,
  },
  // An administrator's, from this computer: refused as a bad request (400).
  {
    method: 'POST',
    path: '/api/mixing/agents/connect',
    need: 'admin',
    body: {},
    safe: true,
  },
  // The Changes view (CH-280): diffs, moments, snapshots and backups,
  // locators and who watches. Ids that don't exist answer 404 once through.
  {
    method: 'GET',
    path: '/api/mixing/changes/diff',
    need: 'mixing.view',
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/mixing/changes/moment',
    need: 'mixing.control',
    body: {},
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/mixing/scenes',
    need: 'mixing.view',
    safe: true,
  },
  { method: 'POST', path: '/api/mixing/scenes', need: 'mixing.control' },
  {
    method: 'POST',
    path: '/api/mixing/scenes/import',
    need: 'mixing.control',
    body: {},
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/mixing/scenes/999999',
    need: 'mixing.view',
    safe: true,
  },
  {
    method: 'PUT',
    path: '/api/mixing/scenes/999999',
    need: 'mixing.control',
    body: { name: 'E2E' },
    safe: true,
  },
  {
    method: 'DELETE',
    path: '/api/mixing/scenes/999999',
    need: 'mixing.control',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/mixing/scenes/999999/diff',
    need: 'mixing.view',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/mixing/scenes/999999/file',
    need: 'mixing.view',
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/mixing/scenes/999999/restore',
    need: 'mixing.control',
    body: {},
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/mixing/scenes/999999/undelete',
    need: 'mixing.control',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/mixing/locators',
    need: 'mixing.view',
    safe: true,
  },
  { method: 'POST', path: '/api/mixing/locators', need: 'mixing.control' },
  {
    method: 'PUT',
    path: '/api/mixing/locators/999999',
    need: 'mixing.control',
    body: { name: 'E2E' },
    safe: true,
  },
  {
    method: 'DELETE',
    path: '/api/mixing/locators/999999',
    need: 'mixing.control',
    safe: true,
  },
  { method: 'GET', path: '/api/mixing/watch', need: 'mixing.view', safe: true },
  {
    method: 'POST',
    path: '/api/mixing/watch',
    need: 'mixing.view',
    body: { holder: 'e2e-permissions', seconds: 0 },
    safe: true,
  },
]

/** This computer's own data: only from this machine, and with permission. */
/**
 * Automations: the list, the history and what is held back, for whoever may
 * see one kind; the mixer's, for who may move its faders. Its switches and
 * pauses ask kind by kind (automations-mixer.api.spec.ts, automations-kinds.api.spec.ts).
 */
const SEE_AUTOMATIONS = [
  'mixing.view',
  'settings.view',
  'livestream.use',
  'programs.view',
  'displays.view',
  'music.use',
]
const AUTOMATIONS: RouteCase[] = [
  {
    method: 'GET',
    path: '/api/automations',
    need: SEE_AUTOMATIONS,
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/automations/gate',
    need: SEE_AUTOMATIONS,
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/automations/runs',
    need: SEE_AUTOMATIONS,
    safe: true,
  },
  // Refused as a bad request (400) or as unknown (404): still past the permission.
  {
    method: 'POST',
    path: '/api/automations/mixer',
    need: 'mixing.control',
    body: {},
    safe: true,
  },
  {
    method: 'PUT',
    path: '/api/automations/mixer/999999999',
    need: 'mixing.control',
    body: {},
    safe: true,
  },
  {
    method: 'DELETE',
    path: '/api/automations/mixer/999999999',
    need: 'mixing.control',
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/automations/mixer/preview',
    need: 'mixing.control',
    body: {},
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/automations/mixer/try',
    need: 'mixing.control',
    body: {},
    safe: true,
  },
  {
    method: 'DELETE',
    path: '/api/automations/mixer/try',
    need: 'mixing.control',
    safe: true,
  },
]

const LOCAL_DATA: RouteCase[] = [
  {
    method: 'GET',
    path: '/api/backup/status',
    need: 'settings.view',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/backup/config',
    need: 'settings.view',
    safe: true,
  },
  {
    method: 'PUT',
    path: '/api/backup/config',
    need: 'settings.edit',
    body: {},
  },
  { method: 'GET', path: '/api/backup/job', need: 'settings.edit' },
  { method: 'POST', path: '/api/backup/local/now', need: 'settings.edit' },
  { method: 'POST', path: '/api/backup/restore', need: 'admin', body: {} },
  {
    method: 'POST',
    path: '/api/backup/local/restore',
    need: 'admin',
    body: {},
  },
  {
    method: 'GET',
    path: '/api/backup/google/connect',
    need: 'admin',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/sync/status',
    need: 'settings.view',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/backend/status',
    need: 'settings.view',
    safe: true,
  },
  {
    method: 'GET',
    path: '/api/backend/check',
    need: 'settings.view',
    safe: true,
  },
  { method: 'PUT', path: '/api/sync/config', need: 'settings.edit', body: {} },
  {
    method: 'GET',
    path: '/api/database/info',
    need: 'settings.view',
    safe: true,
  },
  { method: 'POST', path: '/api/database/export', need: 'admin' },
  { method: 'POST', path: '/api/database/import', need: 'admin' },
  { method: 'POST', path: '/api/database/factory-reset', need: 'admin' },
  { method: 'GET', path: '/api/database/notice', need: 'admin', safe: true },
  {
    method: 'DELETE',
    path: '/api/database/notice',
    need: 'admin',
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/database/rebuild-search-indexes',
    need: 'settings.edit',
  },
  { method: 'GET', path: '/api/system-token', need: 'admin', safe: true },
  { method: 'POST', path: '/api/system-token/regenerate', need: 'admin' },
  { method: 'POST', path: '/api/logs/open', need: 'logs.view' },
  { method: 'POST', path: '/api/sync/cloud', need: 'users.edit', body: {} },
  { method: 'DELETE', path: '/api/sync/cloud', need: 'users.edit' },
  // Also needs settings.edit: it signs out of cloud backup too.
  { method: 'POST', path: '/api/sync/cloud/sign-out', need: 'users.edit' },
  { method: 'GET', path: '/api/sync/cloud/owner/churches', need: 'users.edit' },
]

/** Church Hub Cloud backup: this machine only, and per route. */
const CLOUD_BACKUP: RouteCase[] = [
  { method: 'GET', path: '/api/backup/cloud/status', need: 'settings.view' },
  {
    method: 'POST',
    path: '/api/backup/cloud/sign-in',
    need: 'admin',
    safe: true,
  },
  {
    method: 'POST',
    path: '/api/backup/cloud/confirmations',
    need: 'settings.edit',
    body: {},
  },
  {
    method: 'POST',
    path: '/api/backup/cloud/sign-out',
    need: 'settings.edit',
    body: {},
  },
  {
    method: 'PUT',
    path: '/api/backup/cloud/config',
    need: 'settings.edit',
    body: {},
  },
  { method: 'GET', path: '/api/backup/cloud/backups', need: 'settings.view' },
  { method: 'POST', path: '/api/backup/cloud/backups', need: 'settings.edit' },
  {
    method: 'POST',
    path: '/api/backup/cloud/backups/AAAAAAAAAAAAAAAAAAAAAA/restore',
    need: 'admin',
    body: {},
  },
  {
    method: 'DELETE',
    path: '/api/backup/cloud/backups/AAAAAAAAAAAAAAAAAAAAAA',
    need: 'settings.edit',
  },
]

/** A webhook's URL is a secret (it carries its token): reading needs edit. */
const WEBHOOKS: RouteCase[] = [
  { method: 'GET', path: '/api/webhooks', need: 'settings.edit', safe: true },
  { method: 'POST', path: '/api/webhooks', need: 'settings.edit', body: {} },
  {
    method: 'GET',
    path: '/api/webhooks/events',
    need: 'settings.view',
    safe: true,
  },
  {
    method: 'PUT',
    path: '/api/webhooks/e2e-none',
    need: 'settings.edit',
    body: {},
  },
  { method: 'DELETE', path: '/api/webhooks/e2e-none', need: 'settings.edit' },
  {
    method: 'POST',
    path: '/api/webhooks/e2e-none/test',
    need: 'settings.edit',
  },
  {
    method: 'GET',
    path: '/api/webhooks/e2e-none/deliveries',
    need: 'settings.edit',
    safe: true,
  },
]

/** A room no test server has: with the permission, each answers 404 or 400. */
const NO_ROOM = '/api/chat/rooms/999999'

const CHAT: RouteCase[] = [
  { method: 'GET', path: '/api/chat/keys', need: 'chat.use', safe: true },
  {
    method: 'POST',
    path: '/api/chat/keys',
    need: 'chat.use',
    body: { keys: [] },
    safe: true,
  },
  { method: 'GET', path: '/api/chat/rooms', need: 'chat.use', safe: true },
  {
    method: 'POST',
    path: '/api/chat/rooms',
    need: 'chat.manage',
    body: { name: '' },
    safe: true,
  },
  {
    method: 'PATCH',
    path: NO_ROOM,
    need: 'chat.manage',
    body: { name: 'x' },
    safe: true,
  },
  { method: 'DELETE', path: NO_ROOM, need: 'chat.manage', safe: true },
  {
    method: 'GET',
    path: `${NO_ROOM}/messages`,
    need: 'chat.use',
    safe: true,
  },
  {
    method: 'POST',
    path: `${NO_ROOM}/messages`,
    need: 'chat.use',
    body: { text: 'x' },
    safe: true,
  },
  {
    method: 'DELETE',
    path: `${NO_ROOM}/messages`,
    need: 'chat.manage',
    safe: true,
  },
  { method: 'GET', path: `${NO_ROOM}/links`, need: 'chat.manage', safe: true },
  { method: 'POST', path: `${NO_ROOM}/links`, need: 'chat.manage', safe: true },
  {
    method: 'DELETE',
    path: '/api/chat/links/e2e-none',
    need: 'chat.manage',
    safe: true,
  },
]

const GROUPS: Record<string, RouteCase[]> = {
  'Live Stream': LIVESTREAM,
  'Live Translation': LIVE_TRANSLATION,
  Music: MUSIC,
  MIDI,
  Mixing: MIXING,
  Automations: AUTOMATIONS,
  "This computer's data (backups, sync, database, logs, cloud)": LOCAL_DATA,
  'Church Hub Cloud backup': CLOUD_BACKUP,
  Webhooks: WEBHOOKS,
  Messages: CHAT,
}

/** A permission none of the routes above needs. */
const UNRELATED = 'songs.view'

const tokens = new Map<string, string>()
const createdUsers: number[] = []

/** A signed-in user holding exactly these permissions (one per set). */
async function tokenFor(
  request: APIRequestContext,
  permissions: string[],
): Promise<string> {
  const key = permissions.join(',')
  const known = tokens.get(key)
  if (known) return known
  const res = await request.post('/api/users', {
    data: { name: `E2E route permissions ${key} ${Date.now()}`, permissions },
  })
  expect(res.ok()).toBe(true)
  const { data } = await res.json()
  createdUsers.push(data.user.id)
  tokens.set(key, data.token)
  return data.token
}

function call(
  base: string,
  route: RouteCase,
  headers: Record<string, string> = {},
) {
  const body = route.body === undefined ? undefined : JSON.stringify(route.body)
  return rawRequest(base, route.path, {
    method: route.method,
    headers: body
      ? { 'Content-Type': 'application/json', ...headers }
      : headers,
    body,
  })
}

const label = (route: RouteCase) => `${route.method} ${route.path}`
/** A display (every *.view) holds one of the permissions it accepts. */
const isViewOnly = (need: Need) =>
  need !== 'admin' && [need].flat().some((p) => p.endsWith('.view'))

test.describe('Every route checks its permission', () => {
  test.afterAll(async ({ request }) => {
    for (const id of createdUsers) await request.delete(`/api/users/${id}`)
  })

  test('every route is refused without its permission', async ({
    request,
    baseURL,
  }) => {
    const base = baseURL as string
    const unrelated = await tokenFor(request, [UNRELATED])
    for (const [group, routes] of Object.entries(GROUPS)) {
      await test.step(group, async () => {
        for (const route of routes) {
          // A device on the network with no session.
          expect((await call(lanBaseUrl(), route)).status, label(route)).toBe(
            401,
          )
          // A signed-in user without the permission.
          const lacking = await call(base, route, { 'X-User-Auth': unrelated })
          expect(lacking.status, label(route)).toBe(403)
          // This machine's windows without a session read, never change.
          if (!isViewOnly(route.need)) {
            const display = await call(base, route)
            expect(display.status, label(route)).toBe(403)
          }
        }
      })
    }
  })

  test('every route lets through who holds its permission', async ({
    request,
    baseURL,
  }) => {
    const base = baseURL as string
    for (const [group, routes] of Object.entries(GROUPS)) {
      await test.step(group, async () => {
        for (const route of routes.filter((r) => r.safe)) {
          if (route.need === 'admin') {
            const res = await request.fetch(route.path, {
              method: route.method,
            })
            expect([401, 403], label(route)).not.toContain(res.status())
            continue
          }
          for (const need of [route.need].flat()) {
            const token = await tokenFor(request, [need])
            const res = await call(base, route, { 'X-User-Auth': token })
            expect([401, 403], `${label(route)} with ${need}`).not.toContain(
              res.status,
            )
          }
          if (isViewOnly(route.need)) {
            const display = await call(base, route)
            expect([401, 403], `${label(route)} from a display`).not.toContain(
              display.status,
            )
          }
        }
      })
    }
  })

  test('sign-in returns are bound to their flow, secrets reach only editors, admin routes only admins', async ({
    baseURL,
    request,
  }) => {
    await test.step('sign-in returns arrive without a session, bound to their flow', async () => {
      const base = baseURL as string
      // The Google window on this PC has no session: the nonce decides.
      for (const path of [
        '/api/backup/cloud/callback?nonce=unknown&grant=x',
        '/api/sync/cloud/owner/callback?nonce=unknown&ticket=x&expiresAt=1',
      ]) {
        const res = await rawRequest(base, path)
        expect([401, 403], path).not.toContain(res.status)
        expect(res.headers['set-cookie'], path).toBeUndefined()
      }
    })
    await test.step('secrets go only to those who may change the settings', async () => {
      const base = baseURL as string
      const reader = await tokenFor(request, ['settings.view'])
      const editor = await tokenFor(request, ['settings.view', 'settings.edit'])
      const OBS_PASSWORD = 'e2e-obs-password'
      const GEMINI_KEY = 'e2e-gemini-key'
      const AI_KEY = 'e2e-ai-search-key'

      const obsBefore = (
        await (await request.get('/api/livestream/obs/config')).json()
      ).data
      const translationBefore = await (
        await request.get('/api/live-translation/settings')
      ).json()
      const aiBefore = (
        await (
          await request.get('/api/settings/app_settings/songs_ai_search_config')
        ).json()
      ).data

      try {
        await request.put('/api/livestream/obs/config', {
          data: { password: OBS_PASSWORD },
        })
        await request.put('/api/live-translation/settings', {
          data: { ...translationBefore, geminiApiKey: GEMINI_KEY },
        })
        await request.post('/api/settings/app_settings', {
          data: {
            key: 'songs_ai_search_config',
            value: JSON.stringify({
              enabled: true,
              provider: 'openai',
              model: 'm',
              apiKey: AI_KEY,
            }),
          },
        })

        const reads: Array<[string, string, string]> = [
          ['/api/livestream/obs/config', OBS_PASSWORD, 'passwordSet'],
          ['/api/live-translation/settings', GEMINI_KEY, 'geminiKeySet'],
          [
            '/api/settings/app_settings/live_translation_settings',
            GEMINI_KEY,
            'geminiKeySet',
          ],
          [
            '/api/settings/app_settings/songs_ai_search_config',
            AI_KEY,
            'apiKeySet',
          ],
          ['/api/settings/app_settings', GEMINI_KEY, 'geminiKeySet'],
        ]
        for (const [path, secret, flag] of reads) {
          // Readers (and this machine's windows) learn only that it is set.
          for (const headers of [{ 'X-User-Auth': reader }, {}] as Record<
            string,
            string
          >[]) {
            const res = await rawRequest(base, path, { headers })
            expect(res.status, path).toBe(200)
            expect(res.body, path).not.toContain(secret)
            expect(res.body.replace(/\\"/g, '"'), path).toContain(
              `"${flag}":true`,
            )
          }
          // Editors still get the field: the OBS password in full (they copy
          // it into OBS), API keys masked (secrets at rest).
          const edited = await rawRequest(base, path, {
            headers: { 'X-User-Auth': editor },
          })
          const field =
            flag === 'passwordSet'
              ? 'password'
              : flag.replace('KeySet', 'ApiKey').replace('apiApiKey', 'apiKey')
          expect(edited.body.replace(/\\"/g, '"'), path).toContain(
            `"${field}":"`,
          )
          expect(edited.body, path).not.toContain(`"${flag}"`)
          if (flag === 'passwordSet')
            expect(edited.body, path).toContain(secret)
        }
      } finally {
        await request.put('/api/livestream/obs/config', {
          data: { password: obsBefore.password ?? '' },
        })
        await request.put('/api/live-translation/settings', {
          data: translationBefore,
        })
        if (aiBefore) {
          await request.post('/api/settings/app_settings', {
            data: { key: 'songs_ai_search_config', value: aiBefore.value },
          })
        } else {
          await request.delete(
            '/api/settings/app_settings/songs_ai_search_config',
          )
        }
      }
    })
    await test.step('a non-admin user with every permission is refused admin routes', async () => {
      const base = baseURL as string
      const everything = [
        'settings.view',
        'settings.edit',
        'users.view',
        'users.edit',
        'logs.view',
        'control_room.control',
      ]
      const token = await tokenFor(request, everything)
      for (const route of LOCAL_DATA.filter((r) => r.need === 'admin')) {
        const res = await call(base, route, { 'X-User-Auth': token })
        expect(res.status, label(route)).toBe(403)
      }
    })
  })
})
