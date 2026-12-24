import dgram from 'node:dgram'
import { writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import {
  decodeOscMessage,
  encodeOscMessage,
  type OscArg,
} from '@church-hub/mixer-osc'
import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  AI_MIXING_FOLDER,
  aiMixingBroadcast,
  aiMixingEngine,
  installAiMixing,
  removeAiMixing,
} from './helpers/ai-mixing-setup'
import { startFakeObsSync } from './helpers/fake-obs-sync'
import { createUser, loginToken } from './helpers/mixing-user'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'

/**
 * Importing AI Mixing's virtual mixer into the broadcast mix (CH-381): its
 * files are found on this computer, or given; a plan says what comes and
 * what can't, with nothing changed; one import brings all of it with its
 * values as they were; one undo puts back the setup and the sound card
 * settings that were here; AI Mixing's files are only read; and nothing is
 * imported while a service is live or the mix is on air.
 */

test.describe.configure({ mode: 'serial' })

interface Part {
  name: string
  faderDb: number
  inserts: { id: string; effect: string; [field: string]: unknown }[]
}

interface Config {
  channels: (Part & { source: number; follow: string; strip: object })[]
  groups: Part[]
  fx: Part[]
  master: Part
  output: { target: string; backup: number[] }
  [field: string]: unknown
}

interface Plan {
  found: boolean
  fingerprint: string
  brings: { channels: { name: string; effects: string[] }[] }
  card: { now: string | null; next: string; sampleRate: number } | null
  buffer: { now: number; next: number } | null
  left: { said: { key: string }; text: string }[]
  same: boolean
  blocked: string | null
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
  status = 200,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
  const body = await res.json()
  return (status === 200 ? body.data : body) as T
}

const config = (request: APIRequestContext) =>
  tool<{ config: Config }>(request, 'broadcast_get').then((r) => r.config)

const plan = (request: APIRequestContext, input: object = {}) =>
  tool<Plan>(request, 'broadcast_import_plan', input)

const buffer = async (request: APIRequestContext) =>
  (
    await tool<{ interface: { bufferFrames: number | null } }>(
      request,
      'host_fx_settings',
    )
  ).interface.bufferFrames

async function undo(request: APIRequestContext, groupId: string) {
  const res = await request.post(`/api/mixing/changes/groups/${groupId}/undo`, {
    data: { force: false },
  })
  expect(res.status(), await res.text()).toBe(200)
  expect((await res.json()).data.refused).toEqual([])
}

/** The setup here before the import: one channel of its own. */
async function ownSetup(request: APIRequestContext): Promise<Config> {
  const now = await config(request)
  const { config: own } = await tool<{ config: Config }>(
    request,
    'broadcast_apply',
    {
      label: 'Own setup',
      config: {
        ...now,
        channels: [{ name: 'Mine', source: 1, inserts: [] }],
        profiles: [],
        rules: { scenes: {}, modes: {} },
        detect: { ...(now.detect as object), speech: [], team: [], room: [] },
        output: { ...now.output, target: 'none' },
      },
    },
  )
  return own
}

test.describe("Mixing: AI Mixing's virtual mixer, imported", () => {
  let own: Config

  test.beforeAll(async ({ request }) => {
    removeAiMixing()
    const res = await connectFreshPracticeMixer(request)
    expect(res.ok(), await res.text()).toBe(true)
    await tool(request, 'broadcast_enable', { enabled: false })
    // Another spec, or a stopped run, may have left a buffer chosen.
    await tool(request, 'host_fx_settings', {
      interface: { deviceId: '', sampleRate: null, bufferFrames: null },
    })
    own = await ownSetup(request)
  })

  test.afterAll(() => removeAiMixing())

  test('says so when AI Mixing is not on this computer, and takes its files instead', async ({
    request,
  }) => {
    expect(await plan(request)).toMatchObject({
      found: false,
      looked: expect.arrayContaining([AI_MIXING_FOLDER]),
    })
    // Told apart by what is in them: a download may have renamed them.
    const files = [
      { name: 'engine (1).json', text: JSON.stringify(aiMixingEngine()) },
      { name: 'mix (1).json', text: JSON.stringify(aiMixingBroadcast()) },
    ]
    const given = await plan(request, { files })
    expect(given.brings.channels.map((c) => c.name)).toEqual([
      'Pastor',
      'Vocal',
      'Vocal 2',
    ])
    const refused = async (text: string) =>
      (
        await tool<{ data: { text: { key: string } } }>(
          request,
          'broadcast_import_plan',
          { files: [{ name: 'x.json', text }] },
          400,
        )
      ).data.text.key
    expect(await refused('{"config":')).toBe('aiMixing.unreadable')
    expect(await refused('{"config":{"channels":"no"}}')).toBe(
      'aiMixing.unreadable',
    )
    expect(await refused('{"other":1}')).toBe('aiMixing.notAiMixing')
    expect(await refused('{"config":{}}')).toBe('aiMixing.empty')
    expect(await refused(JSON.stringify(aiMixingEngine()))).toBe(
      'aiMixing.noMix',
    )
    expect(await config(request)).toEqual(own)
  })

  test('plans, brings all of it as it was, and one undo puts back what was here', async ({
    request,
  }) => {
    const aiMixing = installAiMixing()
    const planned = await plan(request)
    expect(planned).toMatchObject({
      found: true,
      same: false,
      blocked: null,
      buffer: { now: 64, next: 128 },
    })
    expect(planned.left.map((l) => l.said.key)).toEqual([
      'aiMixing.left.plugin',
      'aiMixing.left.preset',
      'aiMixing.left.renamed',
      'aiMixing.left.busKey',
      'aiMixing.left.profileDelay',
      'aiMixing.left.hostFx',
      'aiMixing.left.quietLevels',
      'aiMixing.left.output',
      'aiMixing.left.limiter',
    ])
    expect(planned.left[0]?.text).toContain('VST3 plug-in on Pastor')
    expect(await config(request), 'a plan changes nothing').toEqual(own)

    const { groupId } = await tool<{ groupId: string }>(
      request,
      'broadcast_import',
      { fingerprint: planned.fingerprint },
    )
    const from = aiMixingBroadcast().config
    const now = await config(request)
    const [pastor, vocal, second] = now.channels
    expect(pastor).toMatchObject({
      name: 'Pastor',
      source: 9,
      follow: 'alwaysOn',
      strip: from.channels[0]?.strip,
      inserts: [
        { id: 'eq', effect: 'ss-eq', params: { hpfHz: 110 }, bypass: false },
        { id: 'comp', effect: 'bus-comp', bypass: true },
      ],
    })
    expect(pastor?.inserts).toHaveLength(2)
    expect(vocal).toMatchObject({
      source: 13,
      strip: { group: 1, faderDb: -6, pan: 0, sendsDb: [-90, -90, -90, -90] },
      inserts: [{ effect: 'de-esser', preset: null }],
    })
    expect(second).toMatchObject({
      name: 'Vocal 2',
      source: 14,
      inserts: [{ id: 'duck', keyGroup: 0 }],
    })
    // AI Mixing never lets a group's effect hear another group: it comes as it sounded.
    expect(now).toMatchObject({
      groups: [
        { name: 'Speech', faderDb: 0 },
        {
          name: 'Band',
          faderDb: -2,
          inserts: [{ id: 'duck', keyGroup: null }],
        },
      ],
      fx: [{ name: 'Plate', faderDb: -4, inserts: [{ effect: 'plate' }] }],
      master: { faderDb: -1, inserts: [{ effect: 'ss-limiter' }] },
      targetLufs: -14,
      detect: from.detect,
      rules: from.rules,
      // Where the mix goes stays this computer's.
      output: { target: 'none', backup: [31, 32] },
    })
    // The profile keeps its settings but those of the plug-in and of a delay.
    expect(now.profiles).toEqual([
      {
        name: 'Sermon',
        channels: [{ name: 'Vocal', on: false }],
        inserts: [
          { at: 'Pastor', insert: 'eq', params: { hpfHz: 130 } },
          { at: 'Master', insert: 'lim', params: {} },
        ],
      },
    ])
    expect(await buffer(request)).toBe(128)
    expect((await plan(request)).same).toBe(true)
    expect(aiMixing.untouched()).toBe(true)

    await undo(request, groupId)
    expect(await config(request)).toEqual(own)
    expect(await buffer(request)).toBeNull()
  })

  test('refuses a plan AI Mixing has saved over since, and who may not set the mixer up', async ({
    request,
    baseURL,
  }) => {
    installAiMixing()
    const { fingerprint } = await plan(request)
    const changed = aiMixingBroadcast()
    changed.config.targetLufs = -18
    writeFileSync(
      join(AI_MIXING_FOLDER, 'broadcast.json'),
      JSON.stringify(changed),
    )
    const refusal = await tool<{ data: { text: { key: string } } }>(
      request,
      'broadcast_import',
      { fingerprint },
      409,
    )
    expect(refusal.data.text.key).toBe('aiMixing.changedSince')
    expect(await config(request)).toEqual(own)

    const userId = await createUser(request, ['mixing.view', 'mixing.control'])
    const token = await loginToken(baseURL as string, userId)
    for (const name of ['broadcast_import_plan', 'broadcast_import']) {
      const res = await rawRequest(
        baseURL as string,
        `/api/mixing/tools/${name}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `user_auth=${token}`,
          },
          body: JSON.stringify({ fingerprint }),
        },
      )
      expect(res.status, name).toBe(403)
    }
  })

  test('imports nothing while a service is live', async ({ request }) => {
    installAiMixing()
    const obs = await startFakeObsSync()
    const savedObs = (
      await (await request.get('/api/livestream/obs/config')).json()
    ).data as { host: string; port: number }
    try {
      // Streaming as Church Hub connects: it reads OBS's state then.
      obs.setStreaming(true)
      await tool(request, 'obs_connect', {
        host: '127.0.0.1',
        port: obs.port,
        password: '',
      })
      await expect.poll(async () => (await plan(request)).blocked).toBe('live')
      const { fingerprint } = await plan(request)
      const refusal = await tool<{ data: { text: { key: string } } }>(
        request,
        'broadcast_import',
        { fingerprint },
        409,
      )
      expect(refusal.data.text.key).toBe('aiMixing.blocked.live')
      expect(await config(request)).toEqual(own)
    } finally {
      obs.setStreaming(false)
      await request.post('/api/livestream/obs/disconnect')
      await obs.close()
      await request.put('/api/livestream/obs/config', {
        data: { host: savedObs.host, port: savedObs.port },
      })
    }
  })

  test("brings the sound card for the console, and says when it isn't here", async ({
    request,
  }) => {
    const x32 = await startFakeX32()
    const added = await request.post('/api/mixing/consoles', {
      data: { name: 'Hall', kind: 'x32', host: '127.0.0.1', port: x32.port },
    })
    expect(added.ok(), await added.text()).toBe(true)
    const { id } = (await added.json()).data as { id: string }
    try {
      const connected = await request.post(`/api/mixing/consoles/${id}/connect`)
      expect(connected.ok(), await connected.text()).toBe(true)

      installAiMixing({ deviceId: 'gone', deviceName: 'X-USB' })
      const without = await plan(request)
      expect(without.card).toBeNull()
      expect(without.left.map((l) => l.text).join()).toContain(
        '"X-USB" isn\'t on this computer',
      )

      // The test servers have one card: the silent one.
      installAiMixing({ deviceId: 'null', deviceName: 'Null' })
      const planned = await plan(request)
      expect(planned.card).toMatchObject({ now: null, sampleRate: 48000 })
      const { groupId } = await tool<{ groupId: string }>(
        request,
        'broadcast_import',
        { fingerprint: planned.fingerprint },
      )
      expect((await plan(request)).same).toBe(true)
      await undo(request, groupId)
      expect((await plan(request)).card).toEqual(planned.card)
      expect(await config(request)).toEqual(own)
    } finally {
      await request.post('/api/mixing/disconnect')
      await request.delete(`/api/mixing/consoles/${id}`)
      await x32.close()
    }
  })
})

/** An X32 on the network, as far as connecting to it asks. */
async function startFakeX32() {
  const socket = dgram.createSocket('udp4')
  socket.on('message', (data, from) => {
    const message = decodeOscMessage(data)
    if (message?.address !== '/info') return
    const info: OscArg[] = ['V2.07', 'osc-server', 'X32', '4.06']
    socket.send(encodeOscMessage('/info', info), from.port, from.address)
  })
  await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve))
  return {
    port: (socket.address() as AddressInfo).port,
    close: () => new Promise<void>((resolve) => socket.close(() => resolve())),
  }
}
