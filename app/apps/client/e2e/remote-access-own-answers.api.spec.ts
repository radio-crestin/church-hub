import { expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { freePort } from './helpers/free-port'
import { inventedSongs } from './helpers/heavy-work/invented-songs'
import { type LinkDevice, openLinkDevice } from './helpers/link-device'
import { createUser, loginToken } from './helpers/mixing-user'

/**
 * Whatever a device sends over the encrypted link, it is one request of its
 * own: never the start of another device's, with that one's sign-in, nor of
 * its own next one. Each device is answered what it asked.
 */

/** Half a request: whatever came after it on the same connection would end it. */
const HALF_A_REQUEST = Buffer.from(
  'POST /api/presentation/clear HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Rest: ',
).toString('base64')
const METHODS = ['GET', 'HEAD', 'OPTIONS', 'DELETE', 'POST', 'PUT', 'TRACE']
/** What a device could say of where its body ends. */
const SAID_OF_IT: Array<Array<[string, string]>> = [
  [],
  [['Transfer-Encoding', 'identity']],
  [['transfer-encoding', 'xchunked']],
  [['content-length', '0']],
]

const server = new ExtraServer()
test.afterAll(() => server.dispose())

test("a request hidden in what a device without a sign-in sends is never carried out, in nobody's name", async () => {
  test.setTimeout(120_000)
  const lanPort = await freePort()
  await server.start({ CHURCH_HUB_TEST_LAN_PORT: String(lanPort) })
  const api = await server.adminRequest()
  const [song] = inventedSongs('Own', 1, 0)
  const saved = await api.post('/api/songs', { data: song })
  expect(saved.ok(), await saved.text()).toBe(true)
  const shown = await api.post('/api/presentation/temporary-song', {
    data: { songId: (await saved.json()).data.id, slideIndex: 0 },
  })
  expect(shown.ok(), await shown.text()).toBe(true)
  const slide = (await shown.json()).data.updatedAt as number
  const userId = await createUser(api, [
    'control_room.view',
    'control_room.control',
  ])
  const token = await loginToken(server.baseURL, userId)

  const stranger = await openLinkDevice(lanPort)
  const signedIn = await openLinkDevice(lanPort)
  let id = 0
  const ask = async (
    device: LinkDevice,
    path: string,
    headers: Array<[string, string]> = [],
  ) => {
    const asked = ++id
    device.say({ type: 'http', id: asked, method: 'GET', path, headers })
    const answer = () =>
      device.answers.find(
        (message) => message.type === 'http' && message.id === asked,
      )
    await expect.poll(answer, { intervals: [10] }).toBeTruthy()
    const { status, body } = answer() as { status: number; body: string }
    return { status, text: Buffer.from(body, 'base64').toString() }
  }

  try {
    const ping = await ask(stranger, '/ping')
    expect(ping.status).toBe(200)

    for (const method of METHODS) {
      for (const headers of SAID_OF_IT) {
        for (const inParts of [false, true]) {
          const tried = `${method} ${JSON.stringify(headers)}${inParts ? ' in parts' : ''}`
          const request = { id: ++id, method, path: '/ping', headers }
          if (inParts) {
            stranger.say({ type: 'http', ...request, bodyFollows: true })
            stranger.say({ type: 'http-body', id, data: HALF_A_REQUEST })
            stranger.say({ type: 'http-body-end', id })
          } else {
            stranger.say({ type: 'http', ...request, body: HALF_A_REQUEST })
          }
          const { id: sent } = request
          await expect
            .poll(
              () =>
                stranger.answers.some(
                  (answer) => answer.type === 'http' && answer.id === sent,
                ),
              {
                message: tried,
                intervals: [10],
              },
            )
            .toBe(true)

          const me = await ask(signedIn, '/api/auth/me', [
            ['X-User-Auth', token],
          ])
          expect(me.status, tried).toBe(200)
          expect(JSON.parse(me.text).data.id, tried).toBe(userId)
          expect(await ask(stranger, '/ping'), tried).toEqual(ping)
        }
      }
    }

    const state = await api.get('/api/presentation/state')
    expect((await state.json()).data.updatedAt).toBe(slide)
  } finally {
    await Promise.all([stranger.close(), signedIn.close()])
    await api.dispose()
  }
})
