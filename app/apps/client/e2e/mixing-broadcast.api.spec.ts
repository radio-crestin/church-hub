import { type APIRequestContext, expect, test } from '@playwright/test'

import { createUser, loginToken } from './helpers/mixing-user'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'

/**
 * The broadcast mix (CH-299): the livestream's own mix, made by the audio
 * process from the console's USB inputs (here the practice mixer's own card),
 * apart from the hall's mix. Its setup is checked by the mix's own rules,
 * every write is logged on the virtual mixer and undone like the console's,
 * a channel that follows the console goes off the air when the console mutes
 * it, and a viewer reads it but changes nothing.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

interface Strip {
  trimDb: number
  faderDb: number
  pan: number
  group: number
}

interface Insert {
  id: string
  effect: string
  bypass: boolean
  params: Record<string, number>
}

interface Channel {
  name: string
  source: number
  follow: string
  strip: Strip
  inserts: Insert[]
}

interface Config {
  channels: Channel[]
  groups: { name: string; faderDb: number; inserts: Insert[] }[]
  fx: unknown[]
  master: { name: string; faderDb: number; inserts: Insert[] }
  targetLufs: number
  detect: Record<string, unknown>
  profiles: { name: string }[]
  rules: { scenes: Record<string, string>; modes: Record<string, string> }
  output: { target: string; port: number; bitrateKbps: number }
}

interface Write {
  mixer: { kind: string; id: string }
  groupId: string
  changed: number
  skipped: unknown[]
}

interface Status {
  running: boolean
  enabled: boolean
  problem: string | null
  channels?: {
    name: string
    source: number
    consoleOpen: boolean
    onAir: boolean
  }[]
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object,
  status = 200,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
  return (await res.json()).data as T
}

async function undoGroup(request: APIRequestContext, groupId: string) {
  const res = await request.post(`/api/mixing/changes/groups/${groupId}/undo`, {
    data: { force: false },
  })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data as {
    undone: unknown[]
    refused: unknown[]
  }
}

const config = (request: APIRequestContext) =>
  tool<{ config: Config }>(request, 'broadcast_get', {}).then((r) => r.config)

const status = (request: APIRequestContext) =>
  tool<Status>(request, 'broadcast_status', {})

/** Kick on USB 1 follows the console; Voice on USB 9 is always on the air. */
function bandSetup(base: Config): Config {
  return {
    ...base,
    channels: [
      {
        name: 'Kick',
        source: 1,
        follow: 'console',
        strip: { trimDb: 0, faderDb: -6, pan: 0, group: 2 },
        inserts: [],
      } as Channel,
      {
        name: 'Voice',
        source: 9,
        follow: 'alwaysOn',
        strip: { trimDb: 0, faderDb: 0, pan: 0, group: 0 },
        inserts: [],
      } as Channel,
    ],
    profiles: [],
    rules: { scenes: {}, modes: {} },
    output: { ...base.output, target: 'none' },
  }
}

test.describe('Mixing: the broadcast mix on the practice mixer', () => {
  // The mix as it was before "Band setup": the broadcast mix is kept on the
  // server, so another spec on this worker (the OBS output's) may have left
  // its own setup there.
  let beforeBand: Config

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.ok(), await res.text()).toBe(true)
    // USB 1-32 carry the analog inputs, so USB 1 is channel 1 (Kick).
    await tool(request, 'osc_set_parameter', {
      params: ['1-8', '9-16', '17-24', '25-32'].map((block) => ({
        address: `/config/routing/CARD/${block}`,
        value: `AN${block}`,
      })),
    })
  })

  test.afterAll(async ({ request }) => {
    await tool(request, 'broadcast_enable', { enabled: false })
    await tool(request, 'osc_set_parameter', {
      params: [{ address: '/ch/01/mix/on', value: true }],
    })
  })

  test('starts from the four groups and a master, and refuses a setup it cannot run', async ({
    request,
  }) => {
    const base = await config(request)
    expect(base.groups.map((g) => g.name)).toEqual([
      'Speech',
      'Vocals',
      'Instruments',
      'Room',
    ])
    expect(base.master.name).toBe('Master')

    const twins = bandSetup(base)
    twins.channels[1] = { ...twins.channels[1], name: 'Kick' }
    const refused = await request.post('/api/mixing/tools/broadcast_apply', {
      data: { config: twins, label: 'Two kicks' },
    })
    expect(refused.status()).toBe(400)
    expect(await refused.text()).toContain('Two channels')
    expect((await config(request)).channels).toEqual(base.channels)
  })

  test('applies a setup as one change on the virtual mixer and runs it', async ({
    request,
  }) => {
    beforeBand = await config(request)
    const applied = await tool<Write & { config: Config }>(
      request,
      'broadcast_apply',
      { config: bandSetup(beforeBand), label: 'Band setup' },
    )
    expect(applied.mixer).toMatchObject({ kind: 'virtual', id: 'virtual' })
    expect(applied.changed).toBe(1)
    expect(applied.config.channels.map((c) => c.name)).toEqual([
      'Kick',
      'Voice',
    ])

    await tool(request, 'broadcast_enable', { enabled: true })
    await expect
      .poll(async () => (await status(request)).running, { timeout: 20_000 })
      .toBe(true)
    const live = await status(request)
    expect(live.channels?.map((c) => [c.name, c.source])).toEqual([
      ['Kick', 1],
      ['Voice', 9],
    ])

    const versions = await tool<{ version: string; label: string }[]>(
      request,
      'broadcast_versions',
      {},
    )
    expect(versions.map((v) => v.label)).toContain('Band setup')
  })

  test('a channel that follows the console goes off the air when the console mutes it', async ({
    request,
  }) => {
    const kick = async () =>
      (await status(request)).channels?.find((c) => c.name === 'Kick')
    await expect
      .poll(async () => (await kick())?.consoleOpen, { timeout: 10_000 })
      .toBe(true)

    await tool(request, 'osc_set_parameter', {
      params: [{ address: '/ch/01/mix/on', value: false }],
    })
    await expect
      .poll(async () => (await kick())?.consoleOpen, { timeout: 10_000 })
      .toBe(false)
    expect((await kick())?.onAir).toBe(false)
    const voice = (await status(request)).channels?.find(
      (c) => c.name === 'Voice',
    )
    expect(voice?.onAir, 'always on, whatever the console').toBe(true)

    await tool(request, 'osc_set_parameter', {
      params: [{ address: '/ch/01/mix/on', value: true }],
    })
    await expect
      .poll(async () => (await kick())?.consoleOpen, { timeout: 10_000 })
      .toBe(true)
  })

  test('a channel write is logged with what it replaced and undone exactly', async ({
    request,
  }) => {
    const set = await tool<Write & { strip: Strip }>(
      request,
      'broadcast_channel_set',
      { channel: 'kick', faderDb: -12, pan: -0.5 },
    )
    expect(set.changed).toBe(2)
    expect(set.strip).toMatchObject({ faderDb: -12, pan: -0.5 })

    const listed = await request.get(
      `/api/mixing/changes?limit=10&group=${set.groupId}`,
    )
    const { changes } = (await listed.json()).data as {
      changes: {
        change: { target: { kind: string; label: string }; param: string }
        before: unknown
        after: unknown
        mixer: { kind: string } | null
      }[]
    }
    const fader = changes.find((c) => c.change.param === 'faderDb')
    expect(fader).toMatchObject({
      change: { target: { kind: 'broadcast', label: 'Broadcast · Kick' } },
      before: -6,
      after: -12,
      mixer: { kind: 'virtual' },
    })

    const undone = await undoGroup(request, set.groupId)
    expect(undone.undone).toHaveLength(2)
    expect(undone.refused).toEqual([])
    const kick = (await config(request)).channels.find((c) => c.name === 'Kick')
    expect(kick?.strip).toMatchObject({ faderDb: -6, pan: 0 })
  })

  test('adds, sets and removes an insert, each undoable', async ({
    request,
  }) => {
    const added = await tool<Write & { added: string; chain: Insert[] }>(
      request,
      'broadcast_insert_add',
      { at: 'Voice', effect: 'plate', id: 'verb' },
    )
    expect(added.added).toBe('verb')
    expect(added.chain.map((i) => i.effect)).toEqual(['plate'])

    const set = await tool<Write & { insert: Insert }>(
      request,
      'broadcast_insert_set',
      { at: 'Voice', insert: 'verb', params: { decay: 2.4 }, bypass: true },
    )
    expect(set.insert).toMatchObject({ bypass: true, params: { decay: 2.4 } })

    const params = await tool<{ params: { id: string; value: number }[] }>(
      request,
      'broadcast_insert_params',
      { at: 'Voice', insert: 'verb' },
    )
    expect(params.params.find((p) => p.id === 'decay')?.value).toBeCloseTo(2.4)

    await undoGroup(request, set.groupId)
    const back = (await config(request)).channels.find(
      (c) => c.name === 'Voice',
    )?.inserts[0]
    expect(back?.bypass).toBe(false)

    const removed = await tool<Write>(request, 'broadcast_insert_remove', {
      at: 'Voice',
      insert: 'verb',
    })
    expect(
      (await config(request)).channels.find((c) => c.name === 'Voice')?.inserts,
    ).toEqual([])
    await undoGroup(request, removed.groupId)
    expect(
      (await config(request)).channels
        .find((c) => c.name === 'Voice')
        ?.inserts.map((i) => i.id),
    ).toEqual(['verb'])
  })

  test('saves a profile, picks it by hand and back to automatic', async ({
    request,
  }) => {
    await tool(request, 'broadcast_profile_save', {
      profile: {
        name: 'Sermon',
        channels: [{ name: 'Kick', on: false }],
      },
    })
    const rules = await tool<{ rules: Config['rules'] }>(
      request,
      'broadcast_rules_set',
      { modes: { speech: 'Sermon' } },
    )
    expect(rules.rules.modes).toEqual({ speech: 'Sermon' })

    await tool(request, 'broadcast_profile_set', { profile: 'Sermon' })
    expect(
      (
        await tool<{ live: { manualProfile: string | null } }>(
          request,
          'broadcast_get',
          {},
        )
      ).live.manualProfile,
    ).toBe('Sermon')
    await expect
      .poll(
        async () =>
          (await status(request)).channels?.find((c) => c.name === 'Kick')
            ?.onAir,
        { timeout: 10_000 },
      )
      .toBe(false)

    await tool(request, 'broadcast_profile_set', { profile: null })
    await expect
      .poll(
        async () =>
          (await status(request)).channels?.find((c) => c.name === 'Kick')
            ?.onAir,
        { timeout: 10_000 },
      )
      .toBe(true)
  })

  test('restores the setup as it was before a version, as one change set', async ({
    request,
  }) => {
    const versions = await tool<{ version: string; label: string }[]>(
      request,
      'broadcast_versions',
      {},
    )
    const band = versions.find((v) => v.label === 'Band setup')
    expect(band).toBeTruthy()

    const restored = await tool<{ restored: boolean; config: Config }>(
      request,
      'broadcast_restore',
      { version: band?.version },
    )
    expect(restored.restored).toBe(true)
    expect(restored.config.channels).toEqual(beforeBand.channels)
    expect(restored.config.profiles).toEqual(beforeBand.profiles)
  })

  test('a viewer reads the broadcast mix but changes nothing', async ({
    request,
    baseURL,
  }) => {
    const userId = await createUser(request, ['mixing.view'])
    const token = await loginToken(baseURL as string, userId)
    const call = (name: string, input: object) =>
      rawRequest(baseURL as string, `/api/mixing/tools/${name}`, {
        method: 'POST',
        headers: {
          Cookie: `user_auth=${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(input),
      })
    expect((await call('broadcast_status', {})).status).toBe(200)
    expect((await call('broadcast_get', {})).status).toBe(200)
    for (const [name, input] of [
      ['broadcast_enable', { enabled: false }],
      ['broadcast_channel_set', { channel: 'Kick', faderDb: -3 }],
      ['broadcast_output', { target: 'relay' }],
    ] as const) {
      expect((await call(name, input)).status, name).toBe(403)
    }
  })
})
