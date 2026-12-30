import {
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { freePort } from './helpers/free-port'
import { inventedSongs } from './helpers/heavy-work/invented-songs'
import { type LinkDevice, openLinkDevice } from './helpers/link-device'
import { openNetwork } from './helpers/link-network'
import { createUser, loginToken } from './helpers/mixing-user'
import {
  readSidecarProbe,
  SIDECAR_PROBE_PRELOAD,
  sidecarProbeFile,
} from './helpers/sidecar-probe'

/**
 * A device that asks for file after file over the encrypted link and takes
 * none, whoever sends it: the computer reads a few of them and no more, so
 * neither its memory nor the slides pay for it, and every other device is
 * answered beside it. Taken after all, each file comes whole.
 */

const ASSETS = fileURLToPath(new URL('../dist/assets/', import.meta.url))
/** More than one goes with, none so large that all of them take long. */
const FILE_BYTES = [70_000, 300_000] as const
const ASKED = 200
/** The most a device gets read, and changed, at once (tunnelSession's MAX_READS and MAX_CHANGES). */
const READ_AT_ONCE = 8
/** The most long answers beside them, for all devices together (longAnswers). */
const LONG_AT_ONCE = 128
const CHANGED_AT_ONCE = 24

/** With all of those under way on each, more than the 256 fetches Bun has at once. */
const CONNECTIONS = 9
/** Far more than waits unread between two ends of this computer. */
const LARGE_BYTES = 24 * 1024 * 1024
/** Longer than Bun leaves a connection on which nothing moves (10 s). */
const TAKES_NOTHING_MS = 15_000

const WEAK_BYTES_PER_SECOND = 60_000
/** What it takes meanwhile: large files, or many that go in one answer each. */
const TAKES = [
  { what: 'large files', files: 24, bytes: LARGE_BYTES },
  { what: 'small files', files: 200, bytes: 50_000 },
]
/** What the slide may wait for: a piece of every file being read (tunnelSession's DATA_BYTES as text). */
const AHEAD_CHARS = READ_AT_ONCE * 12_000
const SLIDES = 6

let server = new ExtraServer()
test.beforeEach(() => {
  server = new ExtraServer()
})
test.afterEach(() => server.dispose())

const ask = (device: LinkDevice, id: number, path: string) =>
  device.say({
    type: 'http',
    id,
    method: 'GET',
    path,
    headers: [],
    stream: true,
  })

test('files asked for and not taken are left unread but for a few; taken, each is whole', async () => {
  test.setTimeout(180_000)
  const lanPort = await freePort()
  const probeFile = sidecarProbeFile(server.dataDir)
  await server.start(
    {
      CHURCH_HUB_TEST_LAN_PORT: String(lanPort),
      SIDECAR_PROBE_FILE: probeFile,
    },
    { preload: SIDECAR_PROBE_PRELOAD },
  )
  const probe = () => readSidecarProbe(probeFile)
  /** What was read for the device: its requests all go to one address of the server's own. */
  const read = () =>
    Math.max(
      ...Object.entries(probe()?.outbound ?? {})
        .filter(([key]) => key.startsWith('http 127.0.0.1'))
        .map(([, count]) => count),
      0,
    )
  const file = readdirSync(ASSETS).find((name) => {
    const { size } = statSync(`${ASSETS}${name}`)
    return size > FILE_BYTES[0] && size < FILE_BYTES[1]
  })
  expect(file, 'a file of the app to ask for').toBeTruthy()

  const device = await openLinkDevice(lanPort)
  try {
    device.takes = false
    for (let id = 1; id <= ASKED; id++) {
      device.say({
        type: 'http',
        id,
        // However it is written, it is one of the same few.
        method: id % 2 ? 'GET' : 'get',
        path: `/assets/${file}`,
        headers: [],
      })
    }
    await expect.poll(read).toBeGreaterThanOrEqual(LONG_AT_ONCE + READ_AT_ONCE)
    // Two of the probe's samples later nothing more was read.
    const at = probe()?.at ?? 0
    await expect.poll(() => probe()?.at ?? 0).toBeGreaterThan(at + 2000)
    expect(read()).toBe(LONG_AT_ONCE + READ_AT_ONCE)

    // One channel is all a device gets: what waits is counted on it.
    device.takes = true
    const aside = device.sayAside({
      type: 'http',
      id: 1,
      method: 'GET',
      path: '/ping',
      headers: [],
    })

    const answers = () =>
      device.answers.filter((answer) => answer.type === 'http')
    await expect.poll(() => answers().length, { timeout: 120_000 }).toBe(ASKED)
    const whole = readFileSync(`${ASSETS}${file}`).toString('base64')
    expect(
      answers().every(({ status, body }) => status === 200 && body === whole),
    ).toBe(true)
    expect(aside).toEqual([])
  } finally {
    await device.close()
  }
})

test('beside a device that takes nothing on any of its connections, another is answered, and gets a large file whole however late it takes it', async () => {
  test.setTimeout(180_000)
  const lanPort = await freePort()
  const pages = join(server.dataDir, 'pages')
  mkdirSync(pages, { recursive: true })
  writeFileSync(join(pages, 'large.bin'), Buffer.alloc(LARGE_BYTES, 7))
  await server.start({
    CHURCH_HUB_TEST_LAN_PORT: String(lanPort),
    CLIENT_DIST_PATH: pages,
  })
  const other = await openLinkDevice(lanPort)
  const greedy: LinkDevice[] = []
  try {
    for (let at = 0; at < CONNECTIONS; at++) {
      const device = await openLinkDevice(lanPort)
      greedy.push(device)
      device.takes = false
      // Sign-ins begun and never ended, and files.
      for (let id = 1; id <= CHANGED_AT_ONCE; id++) {
        device.say({
          type: 'http',
          id,
          method: 'POST',
          path: '/api/auth/login',
          headers: [['content-type', 'application/json']],
          bodyFollows: true,
        })
      }
      for (let id = 1; id <= READ_AT_ONCE; id++) {
        ask(device, CHANGED_AT_ONCE + id, '/large.bin')
      }
      // The first part is on its way: the files are being read.
      await expect.poll(() => device.answers.length).toBeGreaterThan(0)
    }

    ask(other, 1, '/ping')
    await expect
      .poll(() => other.answers.find((answer) => answer.type === 'http'))
      .toMatchObject({ id: 1, status: 200 })

    ask(other, 2, '/large.bin')
    await expect
      .poll(() => other.answers.some(({ type }) => type === 'http-data'))
      .toBe(true)
    other.takes = false
    // Time is what is tested: nothing of the file moves for this long.
    await new Promise((resolve) => setTimeout(resolve, TAKES_NOTHING_MS))
    other.takes = true
    await expect
      .poll(() => other.answers.find(({ type }) => type === 'http-end'), {
        timeout: 90_000,
      })
      .toEqual({ type: 'http-end', id: 2 })
    const bytes = other.answers.reduce(
      (sum, answer) =>
        answer.type === 'http-data'
          ? sum + Buffer.byteLength(answer.data, 'base64')
          : sum,
      0,
    )
    expect(bytes).toBe(LARGE_BYTES)
  } finally {
    await Promise.all([other, ...greedy].map((device) => device.close()))
  }
})

for (const { what, files, bytes } of TAKES) {
  test(`a device with a weak Wi-Fi that takes many ${what} has each slide after a few pieces of them`, async () => {
    test.setTimeout(180_000)
    const lanPort = await freePort()
    const pages = join(server.dataDir, 'pages')
    mkdirSync(pages, { recursive: true })
    writeFileSync(join(pages, 'file.bin'), Buffer.alloc(bytes, 7))
    await server.start({
      CHURCH_HUB_TEST_LAN_PORT: String(lanPort),
      CLIENT_DIST_PATH: pages,
    })
    const api = await server.adminRequest()
    const [song] = inventedSongs('Weak', 1, 0)
    const saved = await api.post('/api/songs', { data: song })
    expect(saved.ok(), await saved.text()).toBe(true)
    const songId = (await saved.json()).data.id as number
    const token = await loginToken(
      server.baseURL,
      await createUser(api, ['control_room.view']),
    )

    const door = await fetch(`http://127.0.0.1:${lanPort}/api/direct-link`)
    const { data } = (await door.json()) as { data: { link: { port: number } } }
    const network = await openNetwork(data.link.port)
    network.bytesPerSecond = WEAK_BYTES_PER_SECOND
    const device = await openLinkDevice(lanPort, network.port)
    /** When the slide it has now was put up, by the computer's clock. */
    const shownAt = () => {
      const states = device.answers.flatMap((answer) => {
        if (answer.type !== 'ws-message') return []
        const { type, payload } = JSON.parse(answer.data)
        return type === 'presentation_state'
          ? [payload.updatedAt as number]
          : []
      })
      return states.at(-1) ?? 0
    }
    try {
      device.say({ type: 'ws-open', id: 1, path: `/ws?token=${token}` })
      await expect.poll(shownAt).toBeGreaterThan(0)
      for (let id = 1; id <= files; id++) {
        ask(device, id, '/file.bin')
      }
      const calm = device.received
      await expect
        .poll(() => device.received - calm, { timeout: 60_000 })
        .toBeGreaterThan(2 * AHEAD_CHARS)

      // Whatever else the device asks is not behind the large ones.
      if (bytes === LARGE_BYTES) {
        const id = files + 1
        ask(device, id, '/ping')
        await expect
          .poll(() => device.answers.find((answer) => answer.type === 'http'))
          .toMatchObject({ id, status: 200 })
      }

      const waited: number[] = []
      for (let slideIndex = 0; slideIndex < SLIDES; slideIndex++) {
        const shown = await api.post('/api/presentation/temporary-song', {
          data: { songId, slideIndex: slideIndex % 4 },
        })
        expect(shown.ok(), await shown.text()).toBe(true)
        const { updatedAt } = (await shown.json()).data as { updatedAt: number }
        const before = device.received
        await expect
          .poll(shownAt, { timeout: 60_000, intervals: [20] })
          .toBeGreaterThanOrEqual(updatedAt)
        waited.push(device.received - before)
      }
      const measured = `characters before each slide: ${waited.join(', ')}`
      test.info().annotations.push({ type: 'slides', description: measured })
      // The middle one: the first come while the link still finds out how
      // little this Wi-Fi takes. In line behind the files each waits for all.
      const middle = waited.sort((a, b) => a - b)[SLIDES / 2]
      expect(middle, measured).toBeLessThan(AHEAD_CHARS)
    } finally {
      await device.close()
      network.close()
      await api.dispose()
    }
  })
}
