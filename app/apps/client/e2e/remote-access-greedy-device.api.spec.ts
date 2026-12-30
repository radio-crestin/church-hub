import { readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { freePort } from './helpers/free-port'
import { openLinkDevice } from './helpers/link-device'
import {
  readSidecarProbe,
  SIDECAR_PROBE_PRELOAD,
  sidecarProbeFile,
} from './helpers/sidecar-probe'

/**
 * A device that asks for file after file over the encrypted link and takes
 * none, whoever sends it: the computer reads a few of them and no more, so
 * neither its memory nor the slides pay for it. Taken after all, each file
 * comes whole.
 */

const ASSETS = fileURLToPath(new URL('../dist/assets/', import.meta.url))
/** More than one goes with, none so large that all of them take long. */
const FILE_BYTES = [100_000, 300_000] as const
const ASKED = 100
/** The most a device gets read at once (tunnelSession's MAX_READS). */
const READ_AT_ONCE = 24

const server = new ExtraServer()
test.afterAll(() => server.dispose())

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
        .filter(([key]) => key.startsWith('fetch 127.0.0.1'))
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
        method: 'GET',
        path: `/assets/${file}`,
        headers: [],
      })
    }
    await expect.poll(read).toBeGreaterThanOrEqual(READ_AT_ONCE)
    // Two of the probe's samples later nothing more was read.
    const at = probe()?.at ?? 0
    await expect.poll(() => probe()?.at ?? 0).toBeGreaterThan(at + 2000)
    expect(read()).toBe(READ_AT_ONCE)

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
