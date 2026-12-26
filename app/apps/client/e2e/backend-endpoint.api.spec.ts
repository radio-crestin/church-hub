import {
  type APIRequestContext,
  type APIResponse,
  expect,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import {
  type RecordingBackend,
  startRecordingBackend,
} from './helpers/recording-backend'
import { SERVER_PORT } from '../playwright.config'

/**
 * One backend for every feature (docs/backend-endpoint.md): a server pointed
 * at a self-hosted backend with CHURCH_HUB_BACKEND_URL sends Google sign-in,
 * cloud sync, the signaling relay, listener links and feedback there, and nowhere
 * else, under the base's path prefix (the hub's backend is
 * https://hub.radiocrestin.ro/api). With nothing set, every link is on the
 * hub.
 */

const HUB = 'https://hub.radiocrestin.ro'

let backend: RecordingBackend
/** The stand-in under a path prefix, as the hub serves the backend. */
let base: string
let server: ExtraServer
let api: APIRequestContext

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  test.setTimeout(300_000)
  backend = await startRecordingBackend(SERVER_PORT + 603)
  base = `${backend.url}/api`
  server = new ExtraServer()
  await server.start({
    CHURCH_HUB_BACKEND_URL: base,
    // No narrower override from the runner's environment.
    CHURCH_HUB_SIGNALING_URL: '',
    CHURCH_HUB_SYNC_URL: '',
  })
  api = await server.adminRequest()
})

test.afterAll(async () => {
  await api?.dispose()
  await server?.dispose()
  await backend?.stop()
})

/** The page a URL opens, without its query. */
const pageOf = (url: string) => {
  const { origin, pathname } = new URL(url)
  return `${origin}${pathname}`
}

const dataOf = async (response: APIResponse) => {
  expect(response.ok(), await response.text()).toBe(true)
  return (await response.json()).data
}

test.describe('The backend set on this machine', () => {
  test('Google sign-ins, cloud sync, remote access, the listener link and feedback all use the backend set on this machine', async () => {
    await test.step('Google sign-in for YouTube, Drive and the cloud owner opens there', async () => {
      const youtube = await dataOf(
        await api.post('/api/livestream/youtube/sign-in', {
          data: { mode: 'redirect' },
        }),
      )
      expect(pageOf(youtube.authUrl)).toBe(`${base}/auth/youtube`)
      // The desktop app's callback gets the sign-in's state back.
      const returnUrl = new URL(youtube.authUrl).searchParams.get('returnUrl')
      expect(new URL(returnUrl ?? '').searchParams.get('state')).toBe(
        youtube.state,
      )
      // Google's answer comes back to this server, on its own port (not the
      // installed app's 3000).
      expect(new URL(youtube.authUrl).searchParams.get('origin')).toBe(
        server.baseURL,
      )
      expect(new URL(returnUrl ?? '').origin).toBe(server.baseURL)
      const popup = await dataOf(
        await api.post('/api/livestream/youtube/sign-in', {
          data: { mode: 'postMessage' },
        }),
      )
      expect(pageOf(popup.authUrl)).toBe(`${base}/auth/youtube`)

      const drive = await dataOf(await api.get('/api/backup/google/connect'))
      expect(pageOf(drive.authUrl)).toBe(`${base}/auth/drive`)
      expect(new URL(drive.authUrl).searchParams.get('origin')).toBe(
        server.baseURL,
      )

      const owner = await dataOf(
        await api.post('/api/sync/cloud/owner/sign-in', {
          data: { intent: 'connect' },
        }),
      )
      expect(pageOf(owner.authUrl)).toBe(`${base}/sync/owner/sign-in`)
    })
    await test.step('cloud sync registers the church there', async () => {
      // The stand-in's answer isn't a registration: the church stays off.
      await api.post('/api/sync/cloud', { data: {} })
      expect(backend.requests).toContain('POST /api/sync/churches')
    })
    await test.step('remote access opens its room on that relay alone, and its pairing code names it', async () => {
      const settings = await dataOf(
        await api.put('/api/remote-access', { data: { enabled: true } }),
      )
      expect(settings.relay).toBe(base)
      await expect
        .poll(() => backend.requests)
        .toContain('POST /api/signal/register')

      await dataOf(
        await api.put('/api/remote-access', { data: { enabled: false } }),
      )
      await expect
        .poll(() => backend.requests)
        .toContain('POST /api/signal/unregister')
    })
    await test.step('the listener link opens that relay’s listener page', async () => {
      const res = await api.get('/api/live-translation/stream-secret')
      expect(res.ok()).toBe(true)
      const { secret, link } = await res.json()
      expect(link).toBe(`${base}/listen/${secret}`)

      const reset = await api.post('/api/live-translation/stream-secret/reset')
      const renewed = await reset.json()
      expect(renewed.link).toBe(`${base}/listen/${renewed.secret}`)
    })
    await test.step('feedback goes there, and what it answers comes back', async () => {
      const res = await api.post('/api/feedback', {
        data: { message: 'e2e feedback' },
      })
      expect(res.status()).toBe(200)
      expect(await res.json()).toEqual({ success: true, offers: [] })
      expect(backend.requests).toContain('POST /api/feedback')
    })
  })
})

test.describe('A build with no backend set', () => {
  /** The same install restarted with `env` (the suite's own servers point at stand-ins). */
  const restart = async (env: Record<string, string>) => {
    await server.stop()
    await server.start({
      CHURCH_HUB_BACKEND_URL: '',
      CHURCH_HUB_SIGNALING_URL: '',
      CHURCH_HUB_SYNC_URL: '',
      CHURCH_HUB_PUBLIC_APP_URL: '',
      ...env,
    })
    await api.dispose()
    api = await server.adminRequest()
  }

  test('a build with no backend set signs in, relays and links on the hub’s backend, and its links open the web app on the hub', async () => {
    await test.step('signs in, relays and links on the hub’s backend, not the legacy one', async () => {
      test.setTimeout(300_000)
      await restart({})
      const youtube = await dataOf(
        await api.post('/api/livestream/youtube/sign-in'),
      )
      expect(pageOf(youtube.authUrl)).toBe(`${HUB}/api/auth/youtube`)
      const drive = await dataOf(await api.get('/api/backup/google/connect'))
      expect(pageOf(drive.authUrl)).toBe(`${HUB}/api/auth/drive`)
      const owner = await dataOf(
        await api.post('/api/sync/cloud/owner/sign-in', {
          data: { intent: 'connect' },
        }),
      )
      expect(pageOf(owner.authUrl)).toBe(`${HUB}/api/sync/owner/sign-in`)

      const remote = await dataOf(await api.get('/api/remote-access'))
      expect(remote.relay).toBe(`${HUB}/api`)
      const { secret, link } = await (
        await api.get('/api/live-translation/stream-secret')
      ).json()
      expect(link).toBe(`${HUB}/api/listen/${secret}`)
    })
    await test.step('links other devices open go to the web app on the hub', async () => {
      test.setTimeout(300_000)
      // Remote access on the stand-in relay, so nothing reaches the real hub.
      await restart({ CHURCH_HUB_SIGNALING_URL: backend.url })
      await dataOf(
        await api.put('/api/remote-access', { data: { enabled: true } }),
      )
      const endpoints = await dataOf(
        await api.get('/api/screen-links/endpoints'),
      )
      expect(endpoints.internet.publicAppUrl).toBe(HUB)
      await dataOf(
        await api.put('/api/remote-access', { data: { enabled: false } }),
      )
    })
  })
})
