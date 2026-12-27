import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { readAutomations } from './helpers/automations'
import { ExtraServer } from './helpers/extra-server'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * What a church set in Mixer › Service (Slujbă) before v0.1.120 becomes
 * automations that do the same: the default mix one that always applies, each
 * scene's and song's mix one for it. Paused stays paused, nothing else comes
 * on, and it moves once. This takes a fresh install back to v0.1.119's tables
 * with such mixes, and starts the new version on it.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

const value = (number: number, param: string, set: unknown) => ({
  target: { kind: 'channel', number },
  param,
  value: set,
})
const SERMON = 'E2E Predica'
const NORMAL = [value(1, 'level', -5), value(2, 'on', true)]
const IN_SERMON = [value(2, 'on', false), value(3, 'level', -30)]
const IN_SONG = [value(1, 'level', 0)]

let server: ExtraServer
let api: APIRequestContext

const PAUSED = JSON.stringify({ following: false })
const FOLLOWING = JSON.stringify({ following: true })

/** v0.1.119: the mixes in `mix_layers`, the pause in `mixing_following`. */
function toMixes(databasePath: string, following: string) {
  const db = new DatabaseSync(databasePath)
  try {
    db.exec(`
      DROP TABLE mixer_automations;
      DROP TABLE automation_runs;
      CREATE TABLE mix_layers (
        scope TEXT NOT NULL,
        key TEXT NOT NULL,
        mix_values TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (scope, key)
      );
    `)
    const mix = db.prepare('INSERT INTO mix_layers VALUES (?, ?, ?, ?)')
    mix.run('default', '', JSON.stringify(NORMAL), Date.now())
    mix.run('scene', SERMON, JSON.stringify(IN_SERMON), Date.now())
    mix.run('song', '7', JSON.stringify(IN_SONG), Date.now())
    db.prepare(
      `INSERT INTO app_settings (key, value, created_at, updated_at)
        VALUES ('mixing_following', ?, unixepoch(), unixepoch())`,
    ).run(following)
  } finally {
    db.close()
  }
}

/** The mixer automations as they were moved. */
async function moved() {
  const { items } = await readAutomations(api)
  return items
    .filter(({ type }) => type === 'mixer')
    .map(({ enabled, what }) => {
      const { trigger, mixer, values, atEnd } = what.automation as Record<
        string,
        unknown
      >
      return { enabled, trigger, mixer, values, atEnd }
    })
}

async function updateWith(following: string) {
  server = new ExtraServer()
  await server.start()
  await server.stop()
  toMixes(server.databasePath, following)
  await server.start()
  api = await server.adminRequest()
}

async function restart() {
  await api.dispose()
  await server.stop()
  await server.start()
  api = await server.adminRequest()
}

const strips = async (numbers: number[]) => {
  const { channels } = (await (await api.get('/api/mixing/state')).json())
    .data as { channels: { on: boolean; level: number }[] }
  return numbers.map((n) => {
    const { on, level } = channels[n - 1] as { on: boolean; level: number }
    return { on, level: Math.round(level) }
  })
}

test.afterEach(async () => {
  await api?.post('/api/mixing/disconnect')
  await api?.dispose()
  await server?.dispose()
})

test('each mix becomes an automation that does the same, once', async () => {
  await updateWith(FOLLOWING)
  const same = { enabled: true, mixer: null, atEnd: 'restore' }
  const expected = [
    { ...same, trigger: { kind: 'always' }, values: NORMAL },
    {
      ...same,
      trigger: { kind: 'scene', scenes: [SERMON] },
      values: IN_SERMON,
    },
    { ...same, trigger: { kind: 'song', songIds: [7] }, values: IN_SONG },
  ]
  expect(await moved()).toEqual(expected)
  expect((await readAutomations(api)).paused).toEqual([])

  await restart()
  expect(await moved()).toEqual(expected)

  // They set the mixer as the mixes did: the normal mix at once, the scene's over it.
  const connected = await connectFreshPracticeMixer(api)
  expect((await connected.json()).data.state).toBe('connected')
  await expect
    .poll(() => strips([1, 2]))
    .toMatchObject([{ level: -5 }, { on: true }])
  const [, , before] = await strips([1, 2, 3])
  const select = (name: string) =>
    api.post(`/api/livestream/obs/scene/${encodeURIComponent(name)}`)
  await select(SERMON)
  await expect
    .poll(() => strips([1, 2, 3]))
    .toMatchObject([{ level: -5 }, { on: false }, { level: -30 }])
  await select('E2E Pauza')
  await expect
    .poll(() => strips([1, 2, 3]))
    .toMatchObject([{ level: -5 }, { on: true }, before as object])
})

test('paused stays paused: the mixer is left alone until a person resumes', async () => {
  await updateWith(PAUSED)
  expect(await moved()).toHaveLength(3)
  expect((await readAutomations(api)).paused).toEqual(['mixer'])

  await connectFreshPracticeMixer(api)
  const before = await strips([1, 2, 3])
  await api.post(`/api/livestream/obs/scene/${encodeURIComponent(SERMON)}`)
  // Give a step the time it would take, then check nothing moved.
  await new Promise((resolve) => setTimeout(resolve, 1000))
  expect(await strips([1, 2, 3])).toEqual(before)

  await restart()
  expect((await readAutomations(api)).paused).toEqual(['mixer'])
})

for (const unreadable of ['x', 'null']) {
  test(`a pause saved as ${unreadable} doesn’t stop the update: the mixes move, paused`, async () => {
    await updateWith(unreadable)
    expect(await moved()).toHaveLength(3)
    expect((await readAutomations(api)).paused).toEqual(['mixer'])
  })
}
