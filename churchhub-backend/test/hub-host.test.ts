import { describe, expect, test } from 'bun:test'
import adminApp from '../src/admin/adminApp'
import app from '../src/index'
import cdn from '../src/routes/cdn'
import { createHubFetch } from '../src/node/createHubFetch'
import { matchPublicBase } from '../src/node/matchPublicBase'
import { readPublicBases } from '../src/node/readPublicBases'
import type { Bindings } from '../src/types'
import { createMemoryKv } from '../src/node/createMemoryKv'
import { SIGN_IN_ENV } from './support/backupHarness'

/**
 * One backend on several public bases (createHubFetch): the hub host under
 * its `/api` prefix and the older host without one, each request getting
 * links and Google callbacks on the base it came through, so a sign-in that
 * starts on one host comes back to it. Run with `bun test` from
 * churchhub-backend/.
 */
const HUB = 'https://hub.test/api'
const OLD = 'https://old-api.test'
const ROOM = 'r'.repeat(24)

const env = {
  YOUTUBE_CLIENT_ID: 'test-client',
  YOUTUBE_SCOPE: 'scope',
  DRIVE_SCOPE: 'scope',
  // Configured on the hub, as the deployment does.
  YOUTUBE_REDIRECT_URI: `${HUB}/auth/youtube/callback`,
  DRIVE_REDIRECT_URI: `${HUB}/auth/drive/callback`,
  // Registered before better-auth: the owner's on the hub, the admin listener's.
  OWNER_REDIRECT_URI: `${HUB}/sync/owner/callback`,
  ADMIN_REDIRECT_URI: 'http://localhost:8788/admin/callback',
  COOKIE_ENCRYPTION_KEY: '00'.repeat(32),
  COOKIE_NAME: 'yt_oauth_state',
  COOKIE_MAX_AGE: 600,
  ALLOWED_ORIGINS: 'http://localhost:3000',
  PUBLIC_BASE_URL: HUB,
  PUBLIC_BASE_URL_ALIASES: ` ${OLD}/ `,
  SIGNALING_KV: createMemoryKv(),
} as unknown as Bindings

const hubFetch = createHubFetch({ api: app, cdn, admin: adminApp })
const call = (url: string, init?: RequestInit) => hubFetch(new Request(url, init), env)

describe('matchPublicBase', () => {
  const bases = readPublicBases(env)

  test('reads the primary base first, then the aliases, trimmed', () => {
    expect(bases.map(String)).toEqual([`${HUB}`, `${OLD}/`])
  })

  test('strips the prefix of the base the request came through', () => {
    expect(matchPublicBase(bases, new URL('https://hub.test/api/sync/x'))).toEqual({
      base: HUB,
      innerPath: '/sync/x',
    })
    expect(matchPublicBase(bases, new URL('https://hub.test/api'))?.innerPath).toBe('/')
    expect(matchPublicBase(bases, new URL(`${OLD}/sync/x`))).toEqual({
      base: OLD,
      innerPath: '/sync/x',
    })
  })

  test('matches neither another path on the hub nor an unknown host', () => {
    expect(matchPublicBase(bases, new URL('https://hub.test/apix/sync'))).toBeNull()
    expect(matchPublicBase(bases, new URL('https://hub.test/church-page'))).toBeNull()
    expect(matchPublicBase(bases, new URL('http://10.0.0.5:8787/health'))).toBeNull()
  })
})

describe('routes on every base', () => {
  test('the API answers under the hub prefix and on the old host', async () => {
    for (const url of [`${HUB}/health`, `${OLD}/health`, 'http://10.0.0.5:8787/health']) {
      const response = await call(url)
      expect(response.status).toBe(200)
      expect(await response.json()).toMatchObject({ status: 'healthy' })
    }
  })

  test('a path outside the prefix is not the API', async () => {
    expect((await call('https://hub.test/apix/health')).status).toBe(404)
  })

  test("the listener page talks to the base it was opened on", async () => {
    const hubPage = await (await call(`${HUB}/listen/${ROOM}`)).text()
    expect(hubPage).toContain(JSON.stringify(HUB).slice(1, -1))
    const oldPage = await (await call(`${OLD}/listen/${ROOM}`)).text()
    expect(oldPage).toContain(OLD)
    expect(oldPage).not.toContain('hub.test')
  })

  test('POST bodies survive the prefix being stripped', async () => {
    const response = await call(`${HUB}/auth/youtube/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Missing refresh token' })
  })
})

describe('Google callbacks follow the host the sign-in started on', () => {
  const redirectUriOf = async (url: string) => {
    const response = await call(url)
    expect(response.status).toBe(302)
    return new URL(response.headers.get('Location') ?? '').searchParams.get('redirect_uri')
  }
  const query = 'origin=http://localhost:3000&mode=redirect&returnUrl=http://localhost:3000/cb'

  test.each(['youtube', 'drive'])('%s', async (flow) => {
    expect(await redirectUriOf(`${HUB}/auth/${flow}?${query}`)).toBe(
      `${HUB}/auth/${flow}/callback`
    )
    expect(await redirectUriOf(`${OLD}/auth/${flow}?${query}`)).toBe(
      `${OLD}/auth/${flow}/callback`
    )
  })

  test('the state cookie is the host-wide one either way', async () => {
    const response = await call(`${HUB}/auth/youtube?${query}`)
    expect(response.headers.get('Set-Cookie')).toContain('Path=/')
  })

  test.each([HUB, OLD])('the owner sign-in on %s', async (base) => {
    const withSecret = {
      ...env,
      SYNC_SECRET: 'ab'.repeat(32),
      YOUTUBE_CLIENT_SECRET: 'test-client-secret',
      ...SIGN_IN_ENV,
    } as Bindings
    const returnUrl = encodeURIComponent('http://127.0.0.1:3000/cb')
    const response = await hubFetch(
      new Request(`${base}/sync/owner/sign-in?returnUrl=${returnUrl}&nonce=${'n'.repeat(20)}`),
      withSecret
    )
    expect(response.status).toBe(302)
    const location = new URL(response.headers.get('Location') ?? '')
    expect(location.searchParams.get('redirect_uri')).toBe(`${base}/sync/owner/callback`)
  })
})
