import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * The livestream's old mixer rules move into Mixing: each OBS scene's
 * channel mute/unmute lists become that scene's override with the same
 * channels and the same `mix/on` states (marked as affecting the room), the
 * old mixer's address becomes Mixing's console, and the old tables go. This
 * takes a fresh install back to the old schema with old rules, starts the
 * new version on it, and checks the overrides do what the rules did.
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
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'mixer_%'",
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

test('each scene’s mute rules become its override, the old mixer becomes the console, switching scenes acts as the old rules did, and the rules move once', async () => {
  await test.step('each scene’s mute rules become its override, with the same channels and states', async () => {
    expect(server.log).toContain('Moved 3 OBS scene mixer rule(s) into Mixing')
    const mixes = (await (await api.get('/api/mixing/mixes')).json()).data
    const scenes = Object.fromEntries(
      mixes
        .filter((mix: { scope: string }) => mix.scope === 'scene')
        .map((mix: { key: string; values: unknown; affectsRoom: boolean }) => [
          mix.key,
          { values: mix.values, affectsRoom: mix.affectsRoom },
        ]),
    )
    expect(scenes).toEqual({
      'E2E Predica': {
        values: [on(1, true), on(3, false), on(5, false)],
        affectsRoom: true,
      },
      'E2E Cantare': { values: [on(3, true), on(5, true)], affectsRoom: true },
      'E2E Both': { values: [on(7, false)], affectsRoom: true },
    })
  })
  await test.step('the old mixer becomes Mixing’s console, and the old settings are gone', async () => {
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
  await test.step('switching scenes mutes and unmutes the channels as the old rules did', async () => {
    const connected = await api.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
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
  await test.step('the rules move once', async () => {
    await api.dispose()
    await server.stop()
    await server.start()
    api = await server.adminRequest()
    expect(server.log).not.toContain('mixer rule(s) into Mixing')
    const mixes = (await (await api.get('/api/mixing/mixes')).json()).data
    expect(
      mixes.filter((m: { scope: string }) => m.scope === 'scene'),
    ).toHaveLength(3)
  })
})
