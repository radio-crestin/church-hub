import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import worker from '../src/legacy-relay/worker'

/** The backend behind the forwarder: answers with what reached it. */
let backend: ReturnType<typeof Bun.serve>
beforeAll(() => {
  backend = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch: async (request) => {
      const { pathname, search } = new URL(request.url)
      return Response.json(
        {
          method: request.method,
          path: pathname + search,
          body: await request.text(),
          headers: Object.fromEntries(request.headers),
        },
        { status: 418, headers: { 'WWW-Authenticate': 'Bearer' } }
      )
    },
  })
})
afterAll(() => backend.stop(true))

const passOn = (path: string, init?: RequestInit) =>
  worker.fetch(new Request(`https://old.example${path}`, init), {
    BACKEND_URL: `http://127.0.0.1:${backend.port}/api`,
  })

describe('the legacy host’s signaling calls', () => {
  test('reach the backend whole, and its answer comes back as it is', async () => {
    const response = await passOn('/signal/room/offers?wait=25', {
      method: 'POST',
      headers: { Authorization: 'Bearer host-key', Origin: 'http://localhost:3000' },
      body: '{"offer":"sdp"}',
    })
    expect(response.status).toBe(418)
    expect(response.headers.get('WWW-Authenticate')).toBe('Bearer')
    expect(await response.json()).toMatchObject({
      method: 'POST',
      path: '/api/signal/room/offers?wait=25',
      body: '{"offer":"sdp"}',
      headers: { authorization: 'Bearer host-key', origin: 'http://localhost:3000' },
    })
  })

  test('carry the visitor’s own address, never the one they claim', async () => {
    const response = await passOn('/signal/room/check', {
      headers: {
        'CF-Connecting-IP': '198.51.100.1',
        'X-Forwarded-For': '6.6.6.6, 7.7.7.7',
        'X-Real-IP': '6.6.6.6',
      },
    })
    expect((await response.json()).headers).toMatchObject({
      'x-forwarded-for': '198.51.100.1',
      'x-real-ip': '198.51.100.1',
    })
  })
})
