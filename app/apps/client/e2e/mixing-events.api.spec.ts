import { type APIRequestContext, expect, test } from '@playwright/test'

import { rawRequest } from './helpers/raw-request'

/**
 * Mixing events reach only users who may see mixing: the socket only says
 * that the mixer changed, and the console's channels come from
 * /api/mixing/state, which needs mixing.view.
 */

const createdUsers: number[] = []

async function tokenFor(request: APIRequestContext, permissions: string[]) {
  const res = await request.post('/api/users', {
    data: {
      name: `E2E mixing events ${permissions} ${Date.now()}`,
      permissions,
    },
  })
  expect(res.ok()).toBe(true)
  const { data } = await res.json()
  createdUsers.push(data.user.id)
  return data.token as string
}

function listen(baseURL: string) {
  const socket = new WebSocket(`${baseURL.replace(/^http/, 'ws')}/ws`)
  const messages: string[] = []
  socket.onmessage = (event) => messages.push(String(event.data))
  const opened = new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve()
    socket.onerror = () => reject(new Error('The socket did not open'))
  })
  return { socket, messages, opened }
}

test.describe('Mixing events', () => {
  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    for (const id of createdUsers) await request.delete(`/api/users/${id}`)
  })

  test('the socket says the mixer changed; its channels need mixing.view', async ({
    request,
    baseURL,
  }) => {
    const base = baseURL as string
    const { socket, messages, opened } = listen(base)
    await opened
    try {
      await request.post('/api/mixing/connect', { data: { kind: 'practice' } })
      const state = (await (await request.get('/api/mixing/state')).json()).data
      const on = state.channels[0].on as boolean
      await request.post('/api/mixing/apply', {
        data: {
          changes: [
            { target: { kind: 'channel', number: 1 }, param: 'on', value: !on },
            { target: { kind: 'channel', number: 1 }, param: 'on', value: on },
          ],
        },
      })

      const mixing = () =>
        messages
          .map((raw) => JSON.parse(raw) as { type: string; payload: unknown })
          .filter((message) => message.type.startsWith('mixing'))
      await expect
        .poll(() => mixing().map((message) => message.payload))
        .toEqual(
          expect.arrayContaining([
            { what: 'status', updatedAt: expect.any(Number) },
            { what: 'strips', updatedAt: expect.any(Number) },
          ]),
        )
      expect(new Set(mixing().map((message) => message.type))).toEqual(
        new Set(['mixing_changed']),
      )
      expect(messages.join('\n')).not.toContain('Pastor')

      const without = await tokenFor(request, ['control_room.view'])
      const refused = await rawRequest(base, '/api/mixing/state', {
        headers: { 'X-User-Auth': without },
      })
      expect(refused.status).toBe(403)
      expect(refused.body).not.toContain('Pastor')

      const viewer = await tokenFor(request, ['mixing.view'])
      const allowed = await rawRequest(base, '/api/mixing/state', {
        headers: { 'X-User-Auth': viewer },
      })
      expect(allowed.status).toBe(200)
      expect(JSON.parse(allowed.body).data.channels[0].name).toBe('Pastor')
    } finally {
      socket.close()
    }
  })
})
