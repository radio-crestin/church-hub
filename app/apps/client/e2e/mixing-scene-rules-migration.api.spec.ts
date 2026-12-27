import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { readAutomations } from './helpers/automations'
import { ExtraServer } from './helpers/extra-server'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The livestream's old mixer rules become mixer automations: each OBS scene's
 * channel mute/unmute lists one automation for that scene, with the same
 * channels and the same `mix/on` states, the old mixer's address Mixing's
 * console, and the old tables go. This takes a fresh install back to the old
 * schema with old rules, starts the new version on it, and checks the
 * automations do what the rules did.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

const on = (number: number, value: boolean) => ({
  target: { kind: 'channel', number },
  param: 'on',
  value,
})

/** Scene name → its old mixer actions, as the old settings stored them. */
const OLD_RULES: Record<string, string> = {
  'E2E Predica': '{"mute":["03","05"],"unmute":["01"]}',
  'E2E Cantare': '{"mute":[],"unmute":["03","05"]}',
  // The old handler unmuted first, then muted: the mute won.
  'E2E Both': '{"mute":["07"],"unmute":["07"]}',
  'E2E Quiet': '{"mute":[],"unmute":[]}',
}

const OLD_MIXER = { host: '127.0.0.1', port: 10023 }

let server: ExtraServer
let api: APIRequestContext

/** The old schema (drizzle 0012) with the old rules and an enabled X32. */
function toOldMixerRules(databasePath: string) {
  const db = new DatabaseSync(databasePath)
  try {
    db.exec(`
      ALTER TABLE obs_scenes ADD COLUMN mixer_channel_actions text NOT NULL DEFAULT '{"mute":[],"unmute":[]}';
      CREATE TABLE mixer_config (
        id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
        host text DEFAULT '192.168.0.50' NOT NULL,
        port integer DEFAULT 10024 NOT NULL,
        is_enabled integer DEFAULT false NOT NULL,
        channel_count integer DEFAULT 16 NOT NULL,
        created_at integer DEFAULT (unixepoch()) NOT NULL,
        updated_at integer DEFAULT (unixepoch()) NOT NULL
      );
      CREATE TABLE mixer_channels (
        id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
        channel_number integer NOT NULL,
        label text NOT NULL,
        created_at integer DEFAULT (unixepoch()) NOT NULL,
        updated_at integer DEFAULT (unixepoch()) NOT NULL
      );
      DELETE FROM app_settings WHERE key = 'mixing_console';
      DROP TABLE mixer_automations;
    `)
    db.prepare(
      'INSERT INTO mixer_config (host, port, is_enabled, channel_count) VALUES (?, ?, 1, 32)',
    ).run(OLD_MIXER.host, OLD_MIXER.port)
    db.prepare(
      "INSERT INTO mixer_channels (channel_number, label) VALUES (3, 'Band')",
    ).run()
    for (const [name, actions] of Object.entries(OLD_RULES)) {
      db.prepare(
        `INSERT INTO obs_scenes (obs_scene_name, display_name, mixer_channel_actions)
          VALUES (?, ?, ?)`,
      ).run(name, name, actions)
    }
  } finally {
    db.close()
  }
}

function oldSchemaLeft(databasePath: string) {
  const db = new DatabaseSync(databasePath, { readOnly: true })
  try {
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('mixer_config', 'mixer_channels', 'mix_layers')",
      )
      .all()
    const columns = db
      .prepare('PRAGMA table_info(obs_scenes)')
      .all()
      .filter((col) => col.name === 'mixer_channel_actions')
    return [...tables, ...columns]
  } finally {
    db.close()
  }
}

async function channelsOn(numbers: number[]) {
  const res = await api.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  const { channels } = (await res.json()).data as {
    channels: { on: boolean }[]
  }
  return numbers.map((n) => channels[n - 1]?.on)
}

test.beforeAll(async () => {
  server = new ExtraServer()
  await server.start()
  await server.stop()
  toOldMixerRules(server.databasePath)
  await server.start()
  api = await server.adminRequest()
})

test.afterAll(async () => {
  await api?.post('/api/mixing/disconnect')
  await api?.dispose()
  await server?.dispose()
})

/** The mixer automations, by the scenes they wait for. */
async function byScene() {
  const { items } = await readAutomations(api)
  return Object.fromEntries(
    items
      .filter(({ type }) => type === 'mixer')
      .map(({ what, enabled }) => {
        const { trigger, values, atEnd, mixer } = what.automation as {
          trigger: { scenes: string[] }
          values: unknown
          atEnd: string
          mixer: unknown
        }
        return [trigger.scenes.join(), { enabled, values, atEnd, mixer }]
      }),
  )
}

test('each scene’s mute rules become its automation, with the same channels and states', async () => {
  expect(server.log).toContain('Moved 3 OBS scene mixer rule(s) into Mixing')
  const same = { enabled: true, atEnd: 'restore', mixer: null }
  expect(await byScene()).toEqual({
    'E2E Predica': {
      ...same,
      values: [on(1, true), on(3, false), on(5, false)],
    },
    'E2E Cantare': { ...same, values: [on(3, true), on(5, true)] },
    'E2E Both': { ...same, values: [on(7, false)] },
  })
})

test('the old mixer becomes Mixing’s console, and the old settings are gone', async () => {
  const status = (await (await api.get('/api/mixing/status')).json()).data
  expect(status.console).toMatchObject({ kind: 'x32', ...OLD_MIXER })
  expect(oldSchemaLeft(server.databasePath)).toEqual([])
  const scenes = (await (await api.get('/api/livestream/obs/scenes')).json())
    .data
  expect(scenes.length).toBeGreaterThan(0)
  for (const scene of scenes)
    expect(scene).not.toHaveProperty('mixerChannelActions')
  expect((await api.get('/api/livestream/mixer/config')).status()).toBe(404)
})

test('switching scenes mutes and unmutes the channels as the old rules did', async () => {
  const connected = await connectFreshPracticeMixer(api)
  expect((await connected.json()).data.state).toBe('connected')
  const select = (name: string) =>
    api.post(`/api/livestream/obs/scene/${encodeURIComponent(name)}`)

  await select('E2E Predica')
  await expect.poll(() => channelsOn([1, 3, 5])).toEqual([true, false, false])
  await select('E2E Cantare')
  await expect.poll(() => channelsOn([1, 3, 5])).toEqual([true, true, true])
  await select('E2E Both')
  await expect.poll(() => channelsOn([7])).toEqual([false])
})

test('the rules move once', async () => {
  await api.dispose()
  await server.stop()
  await server.start()
  api = await server.adminRequest()
  expect(server.log).not.toContain('mixer rule(s) into Mixing')
  expect(Object.keys(await byScene())).toHaveLength(3)
})
