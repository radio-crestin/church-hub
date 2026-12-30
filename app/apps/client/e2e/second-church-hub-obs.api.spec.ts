import { rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { forgetObsSound, mixingTool } from './helpers/mix-in-obs'
import {
  type MockInput,
  type MockObs,
  startMockObs,
} from './helpers/mock-obs-websocket'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * Two Church Hubs on one computer, and one OBS (CH-451): the second one, a
 * new install or a copy of the first one's data, leaves the sound the first
 * one made in OBS as it is, whatever it is asked. And a Church Hub connects
 * to OBS at start only where that is switched on: it is where it connected
 * before the update, and once someone connected OBS.
 */

test.describe.configure({ mode: 'serial' })

const MIX = 'Church Hub · Broadcast mix'
const MARK = 'church_hub'

const second = new ExtraServer()
let obs: MockObs
let savedObsConfig: Record<string, unknown>

const obsStatus = async (api: APIRequestContext) =>
  (await (await api.get('/api/livestream/obs/status')).json()).data
    .connected as boolean

const obsConfig = async (api: APIRequestContext) =>
  (await (await api.get('/api/livestream/obs/config')).json()).data as {
    autoConnect: boolean
  }

async function saveObs(api: APIRequestContext, data: object) {
  const res = await api.put('/api/livestream/obs/config', { data })
  expect(res.ok(), await res.text()).toBe(true)
}

async function connect(api: APIRequestContext) {
  const res = await api.post('/api/livestream/obs/connect')
  expect(res.ok(), await res.text()).toBe(true)
  await expect.poll(() => obsStatus(api)).toBe(true)
}

/** What people hear from OBS: its sounds, their settings, and the scenes they are in. */
const soundInObs = () => ({ inputs: obs.inputs(), scenes: obs.sceneItems() })

/** The second Church Hub is through with what it does about an OBS it just met: it looked for its sounds, twice. */
async function looksAtObs(work: () => Promise<unknown>) {
  const from = obs.requests().length
  const looks = () =>
    obs
      .requests()
      .slice(from)
      .filter((request) => request === 'GetInputList').length
  await work()
  await expect.poll(looks, { timeout: 15_000 }).toBeGreaterThanOrEqual(2)
  // Then nothing more is asked of OBS: what it had to change, it changed.
  let asked = -1
  await expect(() => {
    const now = obs.requests().length
    const wasQuiet = now === asked
    asked = now
    expect(wasQuiet).toBe(true)
  }).toPass({ intervals: [1500], timeout: 20_000 })
}

/** The second Church Hub's data, changed while it is closed. */
function inItsDatabase(change: (db: DatabaseSync) => void) {
  const db = new DatabaseSync(second.databasePath)
  try {
    change(db)
  } finally {
    db.close()
  }
}

/** The second Church Hub, closed, on a copy of the first one's data. */
function copyFirstToSecond() {
  for (const suffix of ['', '-wal', '-shm']) {
    rmSync(`${second.databasePath}${suffix}`, { force: true })
  }
  const first = new DatabaseSync(TEST_DB_PATH, { readOnly: true })
  first.prepare('VACUUM INTO ?').run(second.databasePath)
  first.close()
}

const mixInput = () =>
  obs.inputs().find(({ inputName }) => inputName === MIX) as MockInput

/** The same sound as versions up to v0.1.122 made it. */
function withoutMark(input: MockInput): MockInput {
  const { [MARK]: _, ...inputSettings } = input.inputSettings
  return { ...input, inputSettings }
}

test.beforeAll(async ({ request }) => {
  const res = await connectFreshPracticeMixer(request)
  expect(res.ok(), await res.text()).toBe(true)
  obs = await startMockObs({ scenes: ['Live', 'Songs'] })
  savedObsConfig = (
    await (await request.get('/api/livestream/obs/config')).json()
  ).data
})

test.afterAll(async ({ request }) => {
  await second.dispose()
  await mixingTool(request, 'broadcast_output', { target: 'none' })
  await mixingTool(request, 'broadcast_enable', { enabled: false })
  await forgetObsSound(request)
  await request.post('/api/livestream/obs/disconnect')
  await request.put('/api/livestream/obs/config', { data: savedObsConfig })
  await obs.close()
})

test('a new Church Hub leaves OBS alone at start until someone connected it, then connects by itself', async () => {
  await second.start()
  let api = await second.adminRequest()
  await saveObs(api, { host: '127.0.0.1', port: obs.port, password: '' })
  await second.stop()

  await second.start()
  api = await second.adminRequest()
  expect((await obsConfig(api)).autoConnect).toBe(false)
  // Opening OBS's settings, which asks this, connects nothing either.
  expect(await obsStatus(api)).toBe(false)
  expect(obs.requests()).toEqual([])

  await connect(api)
  expect((await obsConfig(api)).autoConnect).toBe(true)
  await second.stop()

  await second.start()
  api = await second.adminRequest()
  await expect.poll(() => obsStatus(api)).toBe(true)
})

test('switched off, it no longer connects at start, also after someone connected by hand', async () => {
  let api = await second.adminRequest()
  await saveObs(api, { autoConnect: false })
  await api.post('/api/livestream/obs/disconnect')
  await connect(api)
  expect((await obsConfig(api)).autoConnect).toBe(false)
  await second.stop()

  const from = obs.requests().length
  await second.start()
  api = await second.adminRequest()
  expect(await obsStatus(api)).toBe(false)
  expect(obs.requests().slice(from)).toEqual([])
})

test('a church updating from a version that always connected stays connected', async () => {
  await second.stop()
  // As v0.1.122 left it: its switch off by default, and obeyed by nothing.
  inItsDatabase((db) => {
    db.exec('ALTER TABLE obs_config DROP COLUMN auto_connect_chosen')
    db.exec('UPDATE obs_config SET auto_connect = 0')
  })
  await second.start()
  const api = await second.adminRequest()
  expect((await obsConfig(api)).autoConnect).toBe(true)
  await expect.poll(() => obsStatus(api)).toBe(true)
  await api.post('/api/livestream/obs/disconnect')
})

test('the first Church Hub puts its mix in OBS', async ({ request }) => {
  const { config } = await mixingTool<{ config: Record<string, unknown> }>(
    request,
    'broadcast_get',
  )
  await mixingTool(request, 'broadcast_apply', {
    label: 'A mix for OBS',
    config: {
      ...config,
      channels: [{ name: 'Voice', source: 9, follow: 'alwaysOn' }],
      profiles: [],
      rules: { scenes: {}, modes: {} },
      output: { target: 'obs', port: 0, bitrateKbps: 128, backup: [9] },
    },
  })
  await mixingTool(request, 'broadcast_enable', { enabled: true })
  await saveObs(request, {
    host: '127.0.0.1',
    port: obs.port,
    password: '',
    // Its copies connect at start as well.
    autoConnect: true,
  })
  await request.post('/api/livestream/obs/disconnect')
  await connect(request)
  await expect
    .poll(() => obs.shownIn(MIX), { timeout: 20_000 })
    .toEqual(['Live', 'Songs'])
})

test('a second, new Church Hub leaves the sound of the first one', async () => {
  const before = soundInObs()
  const api = await second.adminRequest()
  await looksAtObs(() => connect(api))
  expect(soundInObs()).toEqual(before)
  await api.post('/api/livestream/obs/disconnect')
})

test('asked for its own sound in OBS, it says another Church Hub’s is there and changes nothing', async () => {
  const before = soundInObs()
  const api = await second.adminRequest()
  await connect(api)
  for (const [tool, data] of [
    ['obs_sound_set', { source: 'mixer' }],
    ['obs_sound_set', { source: 'church-hub' }],
    // The cameras' test mutes sounds and moves their offsets.
    ['obs_sync_start', {}],
  ] as const) {
    const res = await api.post(`/api/mixing/tools/${tool}`, { data })
    expect(res.status(), await res.text()).toBe(409)
    expect(await res.text()).toContain('obsSound.otherChurchHub')
  }
  const { problem } = await mixingTool<{ problem: { key: string } | null }>(
    api,
    'obs_sound',
  )
  expect(problem?.key).toBe('obsSound.otherChurchHub')
  expect(soundInObs()).toEqual(before)
  await api.post('/api/livestream/obs/disconnect')
})

for (const mix of ['playing', 'not playing'] as const) {
  for (const madeBy of ['this version', 'an older version'] as const) {
    test(`a copy of the first one’s data leaves its sound, made by ${madeBy} and ${mix}`, async ({
      request,
    }) => {
      await second.stop()
      copyFirstToSecond()
      // The mixer is off, as on a weekday: nobody has the port OBS reads.
      if (mix === 'not playing') {
        expect((await request.post('/api/mixing/disconnect')).ok()).toBe(true)
      }
      await request.post('/api/livestream/obs/disconnect')
      const marked = mixInput()
      expect(marked.inputSettings[MARK]).toBeTruthy()
      if (madeBy === 'an older version') obs.addInput(withoutMark(marked))

      const before = soundInObs()
      await looksAtObs(() => second.start())
      expect(soundInObs()).toEqual(before)

      const api = await second.adminRequest()
      const plays = await api.post('/api/mixing/connect', {
        data: { kind: 'practice' },
      })
      expect(plays.ok(), await plays.text()).toBe(true)
      await looksAtObs(async () => {
        await api.post('/api/livestream/obs/disconnect')
        await connect(api)
      })
      expect(soundInObs()).toEqual(before)
      await looksAtObs(async () => {
        await mixingTool(api, 'broadcast_output', { target: 'none' })
        await api.post('/api/livestream/obs/disconnect')
        await connect(api)
      })
      expect(soundInObs()).toEqual(before)

      await second.stop()
      obs.addInput(marked)
      if (mix === 'not playing') {
        const again = await request.post('/api/mixing/connect', {
          data: { kind: 'practice' },
        })
        expect(again.ok(), await again.text()).toBe(true)
      }
      await connect(request)
    })
  }
}

for (const where of ['the installed app', 'a copy in another folder']) {
  test(`${where}, updated from an older version, ${where === 'the installed app' ? 'knows its own old sound' : 'claims no old sound'}`, async ({
    request,
  }) => {
    await request.post('/api/livestream/obs/disconnect')
    await second.stop()
    copyFirstToSecond()
    // As v0.1.122 left it, its mix switched to go nowhere while OBS was closed.
    inItsDatabase((db) => {
      db.exec('ALTER TABLE obs_config DROP COLUMN auto_connect_chosen')
      db.exec(
        "DELETE FROM app_settings WHERE key IN ('remember_old_obs_sounds_v1', 'obs_old_sounds')",
      )
      db.exec(
        "UPDATE app_settings SET value = json_set(value, '$.config.output.target', 'none') WHERE key = 'mixing_broadcast'",
      )
    })
    const marked = mixInput()
    obs.addInput(withoutMark(marked))
    const before = soundInObs()

    await looksAtObs(() =>
      second.start(
        where === 'the installed app'
          ? {
              TAURI_MODE: 'true',
              CHURCH_HUB_DATA_DIR: '',
              // Never this computer's own Church Hub's folder.
              HOME: second.dataDir,
              USERPROFILE: second.dataDir,
              APPDATA: second.dataDir,
            }
          : {},
      ),
    )
    if (where === 'the installed app') {
      expect(obs.inputs().map(({ inputName }) => inputName)).not.toContain(MIX)
    } else {
      expect(soundInObs()).toEqual(before)
    }
    await second.stop()
    obs.addInput(marked)
    await connect(request)
  })
}

test('the first one still takes its own sound out of OBS', async ({
  request,
}) => {
  await second.stop()
  await mixingTool(request, 'broadcast_output', { target: 'none' })
  await expect
    .poll(() => obs.inputs().map(({ inputName }) => inputName))
    .not.toContain(MIX)
})
