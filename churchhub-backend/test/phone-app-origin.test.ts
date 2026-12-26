import { expect, test } from 'bun:test'
import app from '../src/index'
import { live, useLiveHarness } from './support/liveHarness'

/**
 * The phone app runs the church's server in its own webview when the church
 * PC is off: its pages' origins (iOS, Android) may call the service with a
 * device token, and never with a cookie.
 */
useLiveHarness()

const ask = (origin: string, headers: string) =>
  app.request(
    '/sync/churches/church/changes',
    {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': headers,
      },
    },
    live.env
  )

test.each(['tauri://localhost', 'http://tauri.localhost'])(
  'the phone app at %s sends its changes and reads what the service says of itself',
  async (origin) => {
    const preflight = await ask(origin, 'authorization,content-encoding,content-type')
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    expect(preflight.headers.get('Access-Control-Allow-Headers')).toContain('Content-Encoding')
    expect(preflight.headers.get('Access-Control-Allow-Credentials')).toBeNull()

    const answer = await app.request(
      '/sync/churches/church/changes',
      { method: 'POST', headers: { Origin: origin, Authorization: 'Bearer chs_none' }, body: '{}' },
      live.env
    )
    expect(answer.status).toBe(401)
    expect(answer.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    expect(answer.headers.get('Access-Control-Expose-Headers')).toContain('X-Sync-Entity-Types')
  }
)

test('another page’s origin is told nothing', async () => {
  for (const origin of ['https://evil.test', 'http://tauri.localhost:8080', 'https://tauri.localhost']) {
    const preflight = await ask(origin, 'authorization')
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBeNull()
  }
})
