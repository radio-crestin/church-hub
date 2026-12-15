import { type APIRequestContext, expect, test } from '@playwright/test'

import { startFakeAudioServer } from './helpers/fake-audio'

/**
 * The church computer's music is controlled over the server's socket, and
 * the socket checks each command against the account that opened it: only
 * one holding `music.use` (the Music page) plays, pauses or sets the
 * volume. Holding settings.view, which used to open the page, isn't enough,
 * nor is a window of this computer without a session. A permission taken
 * away counts without reconnecting. The desktop app's own windows, signed
 * in with `?token=`, keep playing it.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

interface Message {
  type: string
  payload?: Record<string, unknown>
}

const createdUsers: number[] = []

async function createUser(request: APIRequestContext, permissions: string[]) {
  const res = await request.post('/api/users', {
    data: { name: `E2E page permissions ${Date.now()}`, permissions },
  })
  expect(res.ok()).toBe(true)
  const { data } = await res.json()
  createdUsers.push(data.user.id)
  return { id: data.user.id as number, token: data.token as string }
}

/** A socket like the app's: signed in with `?token=`, or none. */
async function openSocket(baseURL: string, token?: string) {
  const query = token ? `?token=${encodeURIComponent(token)}` : ''
  const socket = new WebSocket(`${baseURL.replace(/^http/, 'ws')}/ws${query}`)
  const messages: Message[] = []
  socket.onmessage = (event) => messages.push(JSON.parse(String(event.data)))
  await new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve()
    socket.onerror = () => reject(new Error('The socket did not open'))
  })
  return {
    messages,
    send: (message: Message) => socket.send(JSON.stringify(message)),
    close: () => socket.close(),
  }
}

type Socket = Awaited<ReturnType<typeof openSocket>>

const volumes = (socket: Socket) =>
  socket.messages
    .filter((message) => message.type === 'music_state')
    .map((message) => message.payload?.volume)

const setVolume = (socket: Socket, level: number) =>
  socket.send({ type: 'music_volume', payload: { level } })

const refusals = (socket: Socket) =>
  socket.messages.filter((message) => message.type === 'command_refused')

test.describe('Music commands check the account', () => {
  let observer: Socket
  let restore: Socket
  let initialVolume: number
  let stopFakeAudio: (() => void) | undefined

  test.beforeAll(async ({ request, baseURL }) => {
    // The player takes commands once it has an audio server.
    stopFakeAudio = await startFakeAudioServer()
    observer = await openSocket(baseURL as string)
    await expect.poll(() => volumes(observer).length).toBeGreaterThan(0)
    initialVolume = volumes(observer).at(-1) as number
    const { token } = await createUser(request, ['music.use'])
    restore = await openSocket(baseURL as string, token)
  })

  test.afterAll(async ({ request }) => {
    setVolume(restore, initialVolume)
    await expect.poll(() => volumes(observer).at(-1)).toBe(initialVolume)
    observer.close()
    restore.close()
    for (const id of createdUsers) await request.delete(`/api/users/${id}`)
    stopFakeAudio?.()
  })

  test("music commands follow the account's permission", async ({
    request,
    baseURL,
  }) => {
    await test.step('refused without music.use, settings.view or not', async () => {
      const { token } = await createUser(request, ['settings.view'])
      const lacking = await openSocket(baseURL as string, token)
      const display = await openSocket(baseURL as string)
      try {
        const level = initialVolume === 23 ? 24 : 23
        setVolume(lacking, level)
        setVolume(display, level)
        for (const socket of [lacking, display]) {
          await expect.poll(() => refusals(socket).length).toBe(1)
          expect(refusals(socket)[0]?.payload).toEqual({
            command: 'music_volume',
            permissions: ['music.use'],
          })
        }
        // Nothing changed: a permitted command after them is the next state.
        setVolume(restore, initialVolume)
        await expect.poll(() => volumes(observer).at(-1)).toBe(initialVolume)
        expect(volumes(observer)).not.toContain(level)
      } finally {
        lacking.close()
        display.close()
      }
    })
    await test.step('a command no one may send is refused; ping is for anyone', async () => {
      const display = await openSocket(baseURL as string)
      try {
        display.send({ type: 'ping' })
        display.send({ type: 'made_up_command' })
        await expect.poll(() => refusals(display).length).toBe(1)
        expect(refusals(display)[0]?.payload).toEqual({
          command: 'made_up_command',
          permissions: [],
        })
        expect(display.messages.some(({ type }) => type === 'pong')).toBe(true)
      } finally {
        display.close()
      }
    })
    await test.step('let through with music.use, until it is taken away', async () => {
      const { id, token } = await createUser(request, ['music.use'])
      const allowed = await openSocket(baseURL as string, token)
      try {
        const level = initialVolume === 31 ? 32 : 31
        setVolume(allowed, level)
        await expect.poll(() => volumes(observer).at(-1)).toBe(level)
        expect(refusals(allowed)).toHaveLength(0)

        const taken = await request.put(`/api/users/${id}/permissions`, {
          data: { permissions: ['songs.view'] },
        })
        expect(taken.ok()).toBe(true)
        // The socket's account is looked up again within two seconds.
        await expect
          .poll(
            () => {
              setVolume(allowed, initialVolume)
              return refusals(allowed).length
            },
            { intervals: [1000], timeout: 10_000 },
          )
          .toBeGreaterThan(0)
      } finally {
        allowed.close()
      }
    })
    await test.step("the desktop app's own window, signed in with ?token=, plays", async () => {
      // The desktop app keeps no cookie on macOS: its socket carries the
      // signed-in super admin's token instead.
      const { cookies } = await request.storageState()
      const token = cookies.find((cookie) => cookie.name === 'user_auth')?.value
      expect(token).toBeTruthy()
      const desktop = await openSocket(baseURL as string, token)
      try {
        const level = initialVolume === 37 ? 38 : 37
        setVolume(desktop, level)
        await expect.poll(() => volumes(observer).at(-1)).toBe(level)
        expect(refusals(desktop)).toHaveLength(0)
      } finally {
        desktop.close()
      }
    })
  })
})
