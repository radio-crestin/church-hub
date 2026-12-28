import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { runTool } from './helpers/mixing-tool'

/**
 * An update from v0.1.119 (CH-421): there was one broadcast mix, listed as a
 * mixer or not. A server of its own is set up as a church's was, taken back
 * to what v0.1.119 kept, and started again: that mix is the ready-made
 * virtual mixer, with its name, setup, switch and configurations as they were.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

interface Mix {
  config: { channels: { name: string }[]; output: { target: string } }
  live: { enabled: boolean }
}

interface Mixer {
  kind: string
  id: string
  name: string
  configurations: { name: string }[]
}

let server: ExtraServer
let api: APIRequestContext
let before: Mix

/** What v0.1.119 kept: no list of mixers, the one mix listed as a device, its configurations of no mixer. */
function toVersion119(databasePath: string) {
  const db = new DatabaseSync(databasePath)
  try {
    db.exec(`
      ALTER TABLE mixing_virtual_configs DROP COLUMN mixer_id;
      DELETE FROM app_settings WHERE key = 'mixing_virtual_mixers';
    `)
    db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?)').run(
      'mixing_virtual_device',
      JSON.stringify({ name: 'Stream desk', sourceConsoleId: null }),
    )
  } finally {
    db.close()
  }
}

const virtualMixers = async () => {
  const mixers = (await (await api.get('/api/mixing/mixers')).json()).data
  return (mixers as Mixer[]).filter(({ kind }) => kind === 'virtual')
}

test.beforeAll(async () => {
  server = new ExtraServer()
  await server.start()
  api = await server.adminRequest()
  const { config } = await runTool<Mix>(api, 'broadcast_get')
  await runTool(api, 'broadcast_apply', {
    label: 'As v0.1.119 kept it',
    config: {
      ...config,
      channels: [{ name: 'Pastor', source: 9, follow: 'alwaysOn' }],
    },
  })
  await runTool(api, 'mixer_configuration_save', {
    mixer: { kind: 'virtual', id: 'virtual' },
    name: 'Sunday',
  })
  await runTool(api, 'broadcast_enable', { enabled: true })
  before = await runTool<Mix>(api, 'broadcast_get')
  await api.dispose()
  await server.stop()
  toVersion119(server.databasePath)
  await server.start()
  api = await server.adminRequest()
})

test.afterAll(async () => {
  await api?.dispose()
  await server?.dispose()
})

test('the one mix there was is the ready-made virtual mixer, as it was set up', async () => {
  expect(await virtualMixers()).toMatchObject([
    {
      id: 'virtual',
      name: 'Stream desk',
      virtual: { playing: true, enabled: true },
    },
  ])
  const mix = await runTool<Mix>(api, 'broadcast_get')
  expect(mix.config).toEqual(before.config)
  expect(mix.config.channels.map(({ name }) => name)).toEqual(['Pastor'])
  expect(mix.live).toEqual(before.live)
})

test('its configurations are still its own, and none is another mixer’s', async () => {
  await runTool(api, 'mixer_create')
  const [readyMade, made] = await virtualMixers()
  expect(readyMade?.configurations.map(({ name }) => name)).toContain('Sunday')
  expect(made?.configurations.map(({ name }) => name)).not.toContain('Sunday')
})
