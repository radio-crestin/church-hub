import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { waitForAgentWriteWindow } from './helpers/agent-write-window'
import { startFakeObsSync } from './helpers/fake-obs-sync'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Measurement-mic capture setups (CH-294, AI Mixing's capture-tools): saved
 * setups, the console input configured for the mic through the change log
 * and put back exactly as it was (the practice X32 and an XR18 emulator),
 * and the outputs a speaker can be driven from (room_list_outputs).
 */

type Value = boolean | number | string

interface Setup {
  id: string
  name: string
  previousNames: string[]
  route: string
  mixer?: {
    consoleId: string
    input: number
    channel?: number
    usbChannel?: number
    configuredAt?: string
    changeGroups?: string[]
  }
  computer: { inputDevice: string; inputChannel: number }
}

interface Configured {
  verified: boolean
  channel: number
  usbChannel: number
  groupId?: string
  applied?: unknown[]
  setup: Setup
}

interface Output {
  label: string
  group: string
  ref: { kind: string; number?: number; deviceId?: string }
}

const ECM8000 = {
  name: 'Behringer ECM8000',
  connection: 'xlr',
  needsPhantom: true,
}

async function tool<T = unknown>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function refused(
  request: APIRequestContext,
  name: string,
  input: object,
  status = 400,
): Promise<string> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
  return (await res.json()).error as string
}

async function connect(request: APIRequestContext, data: object) {
  const res = await request.post('/api/mixing/connect', { data })
  expect((await res.json()).data.state).toBe('connected')
}

async function read(
  request: APIRequestContext,
  addresses: string[],
): Promise<Value[]> {
  const values = await tool<{ value: Value }[]>(request, 'osc_get_parameter', {
    address: addresses,
  })
  return values.map((v) => v.value)
}

async function write(
  request: APIRequestContext,
  values: [string, Value][],
): Promise<void> {
  const res = await request.post('/api/mixing/apply', {
    data: {
      changes: values.map(([param, value]) => ({
        target: { kind: 'console' },
        param,
        value,
      })),
    },
  })
  expect(res.status(), await res.text()).toBe(200)
}

const setups = (request: APIRequestContext) =>
  tool<(Setup & { warnings?: string[] })[]>(request, 'capture_list_setups')

test.describe('Mixing: measurement-mic capture setups', () => {
  test.describe.configure({ mode: 'serial' })

  let emulator: Xr18Emulator | null = null

  test.afterAll(async ({ request }) => {
    expect(
      (await (await connectFreshPracticeMixer(request)).json()).data.state,
    ).toBe('connected')
    for (const setup of await setups(request)) {
      if (setup.mixer?.changeGroups?.length) {
        await tool(request, 'capture_restore_mixer_input', {
          setupId: setup.id,
          force: true,
        })
      }
      await tool(request, 'capture_remove_setup', { setupId: setup.id })
    }
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.put('/api/mixing/safety', { data: { preacherChannel: null } })
    await request.post('/api/mixing/disconnect')
    await emulator?.close()
  })

  test('an interface setup is saved, found by its name, renamed, and removed', async ({
    request,
  }) => {
    expect(
      await refused(request, 'capture_save_setup', {
        name: 'UMIK',
        mic: { name: 'miniDSP UMIK-1', connection: 'usb', needsPhantom: false },
        route: 'usb-interface',
        computer: { inputDevice: 'Umik-1' },
      }),
    ).toContain('inputChannel')

    const saved = await tool<{ setup: Setup; warnings: string[] }>(
      request,
      'capture_save_setup',
      {
        name: 'UMIK on the laptop USB 2',
        mic: { name: 'miniDSP UMIK-1', connection: 'usb', needsPhantom: false },
        route: 'usb-interface',
        computer: { inputDevice: 'Umik-1', inputChannel: 1 },
        interfaceNotes: 'Plugged into the left USB port',
      },
    )
    expect(saved.setup).toMatchObject({
      id: 'minidsp-umik-1-interface',
      route: 'usb-interface',
      computer: { inputDevice: 'Umik-1', inputChannel: 1, sampleRate: 48000 },
    })
    expect(saved.warnings.join(' ')).toContain('says USB 2')
    expect(saved.warnings.join(' ')).toContain('No calibration')

    const renamed = await tool<{ setup: Setup; warnings: string[] }>(
      request,
      'capture_save_setup',
      {
        setupId: 'minidsp-umik-1-interface',
        name: 'UMIK on the laptop',
        mic: { name: 'miniDSP UMIK-1', connection: 'usb', needsPhantom: false },
        calibration: { type: 'per-unit', serial: '700-1234' },
        route: 'usb-interface',
        computer: { inputDevice: 'Umik-1', inputChannel: 1 },
      },
    )
    expect(renamed.setup).toMatchObject({
      id: 'minidsp-umik-1-interface',
      previousNames: ['UMIK on the laptop USB 2'],
    })
    expect(renamed.warnings).toEqual([])

    const got = await tool<{ setup: Setup; next: string }>(
      request,
      'capture_get_setup',
      { setupId: 'UMIK on the laptop USB 2' },
    )
    expect(got.setup.name).toBe('UMIK on the laptop')
    expect(got.next).toContain('capture_level_check')
    expect((await setups(request)).map((s) => s.id)).toContain(
      'minidsp-umik-1-interface',
    )

    // Its level is checked on the computer's sound card (a dry run here: the card isn't plugged in).
    expect(
      await tool(request, 'capture_level_check', {
        setupId: 'UMIK on the laptop',
        simulate: { levelDbfs: -20 },
      }),
    ).toMatchObject({ verdict: 'ok', source: 'simulated', device: 'Umik-1' })
    expect(
      (
        await tool<{ next: string }>(request, 'capture_get_setup', {
          setupId: 'UMIK on the laptop',
        })
      ).next,
    ).toBe('Ready to measure.')

    expect(
      await tool(request, 'capture_remove_setup', {
        setupId: 'UMIK on the laptop',
      }),
    ).toEqual({ removed: 'minidsp-umik-1-interface' })
    expect(
      await refused(request, 'capture_get_setup', {
        setupId: 'UMIK on the laptop',
      }),
    ).toContain('No capture setup')
  })

  test('the practice X32: configuring the mic input is one logged change set, and restoring puts back exactly what was there', async ({
    request,
  }) => {
    await connectFreshPracticeMixer(request)
    const addresses = [
      '/headamp/004/gain',
      '/headamp/004/phantom',
      '/ch/05/config/name',
      '/ch/05/eq/on',
      '/ch/05/mix/st',
      '/ch/05/mix/01/on',
      '/config/routing/CARD/1-8',
    ]
    // A channel in use, as a church would have it.
    await write(request, [
      ['/headamp/004/gain', 12],
      ['/headamp/004/phantom', false],
      ['/ch/05/config/name', 'Alto'],
      ['/ch/05/eq/on', true],
      ['/ch/05/mix/st', true],
      ['/ch/05/mix/01/on', true],
      ['/config/routing/CARD/1-8', 'CARD1-8'],
    ])
    const before = await read(request, addresses)

    const saved = await tool<{ setup: Setup; next: string }>(
      request,
      'capture_save_setup',
      {
        name: 'ECM8000 through the desk',
        mic: ECM8000,
        route: 'mixer',
        mixer: { input: 5 },
        computer: { inputDevice: 'X-USB' },
      },
    )
    expect(saved.setup).toMatchObject({
      id: 'behringer-ecm8000-mixer',
      mixer: { input: 5 },
      computer: { inputChannel: 5 },
    })
    expect(saved.next).toContain('capture_configure_mixer_input')

    const plan = await tool<{ steps: { address: string }[] }>(
      request,
      'capture_configure_mixer_input',
      { setupId: 'behringer-ecm8000-mixer', dryRun: true },
    )
    expect(plan.steps.map((s) => s.address)).toEqual(
      expect.arrayContaining(addresses),
    )
    expect(await read(request, addresses)).toEqual(before)

    const configured = await tool<Configured>(
      request,
      'capture_configure_mixer_input',
      { setupId: 'behringer-ecm8000-mixer', reason: 'room measurement' },
    )
    expect(configured).toMatchObject({
      verified: true,
      channel: 5,
      usbChannel: 5,
    })
    expect(configured.setup.mixer?.configuredAt).toBeTruthy()
    expect(configured.setup.mixer?.changeGroups).toEqual([configured.groupId])
    expect(await read(request, addresses)).toEqual([
      30,
      true,
      'MEAS MIC',
      false,
      false,
      false,
      'AN1-8',
    ])

    const changes = await (
      await request.get(`/api/mixing/changes?groupId=${configured.groupId}`)
    ).json()
    expect(JSON.stringify(changes)).toContain('room measurement')

    // A new gain is one more change set; the restore undoes both.
    const louder = await tool<Configured>(
      request,
      'capture_configure_mixer_input',
      { setupId: 'behringer-ecm8000-mixer', gainDb: 36 },
    )
    expect(louder.applied).toHaveLength(1)
    expect(louder.setup.mixer?.changeGroups).toHaveLength(2)

    const heard = await tool<{
      channel: number
      source: string
      verdict: string
    }>(request, 'capture_level_check', {
      setupId: 'behringer-ecm8000-mixer',
      seconds: 1,
    })
    expect(heard).toMatchObject({ channel: 5, source: 'console-meter' })
    expect([
      'no-signal',
      'too-low',
      'low',
      'ok',
      'hot',
      'clipping',
      'unsteady',
    ]).toContain(heard.verdict)

    const restored = await tool<{ restored: number; refused: unknown[] }>(
      request,
      'capture_restore_mixer_input',
      { setupId: 'behringer-ecm8000-mixer' },
    )
    expect(restored.refused).toEqual([])
    expect(restored.restored).toBeGreaterThan(0)
    expect(await read(request, addresses)).toEqual(before)

    const after = await tool<{ setup: Setup }>(request, 'capture_get_setup', {
      setupId: 'behringer-ecm8000-mixer',
    })
    expect(after.setup.mixer?.configuredAt).toBeUndefined()
    expect(after.setup.mixer?.changeGroups).toBeUndefined()
    expect(
      await tool(request, 'capture_restore_mixer_input', {
        setupId: 'behringer-ecm8000-mixer',
      }),
    ).toMatchObject({ restored: 0 })
  })

  test("a value moved since is not overwritten by the restore unless forced, and the preacher's channel is never taken", async ({
    request,
  }) => {
    await tool<Configured>(request, 'capture_configure_mixer_input', {
      setupId: 'behringer-ecm8000-mixer',
    })
    await write(request, [['/headamp/004/gain', 40]])
    const partial = await tool<{
      refused: { reason: string }[]
      next?: string
    }>(request, 'capture_restore_mixer_input', {
      setupId: 'behringer-ecm8000-mixer',
    })
    expect(partial.refused).toEqual([
      expect.objectContaining({ reason: 'changed_since' }),
    ])
    expect(partial.next).toContain('force')
    expect((await read(request, ['/headamp/004/gain']))[0]).toBe(40)

    await tool(request, 'capture_restore_mixer_input', {
      setupId: 'behringer-ecm8000-mixer',
      force: true,
    })
    expect((await read(request, ['/headamp/004/gain']))[0]).toBe(12)

    await request.put('/api/mixing/safety', { data: { preacherChannel: 5 } })
    expect(
      await refused(request, 'capture_configure_mixer_input', {
        setupId: 'behringer-ecm8000-mixer',
      }),
    ).toContain("preacher's channel")
    await request.put('/api/mixing/safety', { data: { preacherChannel: null } })
  })

  test('an agent asks before phantom power and gain, and nobody sets the mic up while the service is live unless the user confirms', async ({
    request,
    baseURL,
  }) => {
    const setupId = 'behringer-ecm8000-mixer'
    const { token } = (
      await (await request.get('/api/mixing/agents/connection')).json()
    ).data as { token: string }
    // The earlier tests' moves hold the strip against an agent: let it go.
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    const agent = await playwrightRequest.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
      extraHTTPHeaders: { Authorization: `Bearer ${token}` },
    })
    try {
      const unasked = await refused(agent, 'capture_configure_mixer_input', {
        setupId,
      })
      expect(unasked).toContain('phantom power on')
      expect(unasked).toContain('userAgreed')
      await waitForAgentWriteWindow(request)
      expect(
        await tool<Configured>(agent, 'capture_configure_mixer_input', {
          setupId,
          userAgreed: true,
        }),
      ).toMatchObject({ verified: true })
    } finally {
      await agent.dispose()
    }
    await tool(request, 'capture_restore_mixer_input', { setupId })

    const obs = await startFakeObsSync()
    const savedObs = (
      await (await request.get('/api/livestream/obs/config')).json()
    ).data as { host: string; port: number }
    await request.put('/api/livestream/obs/scene-automation', {
      data: { enabled: false },
    })
    try {
      await tool(request, 'obs_connect', {
        host: '127.0.0.1',
        port: obs.port,
        password: '',
      })
      obs.setStreaming(true)
      expect(
        await refused(
          request,
          'capture_configure_mixer_input',
          { setupId },
          409,
        ),
      ).toContain('OBS is live')
      // A dry run only reads: it is never refused.
      await tool(request, 'capture_configure_mixer_input', {
        setupId,
        dryRun: true,
      })
      expect(
        await tool<Configured>(request, 'capture_configure_mixer_input', {
          setupId,
          allowWhileLive: true,
        }),
      ).toMatchObject({ verified: true })
      await tool(request, 'capture_restore_mixer_input', { setupId })
    } finally {
      obs.setStreaming(false)
      await request.post('/api/livestream/obs/disconnect')
      await obs.close()
      await request.put('/api/livestream/obs/config', {
        data: { host: savedObs.host, port: savedObs.port },
      })
      await request.put('/api/livestream/obs/scene-automation', {
        data: { enabled: true },
      })
    }
  })

  test("the mic's USB card block is refused while a monitor's routing holds it", async ({
    request,
  }) => {
    const monitor = await tool<{ usbChannels: number[] }>(
      request,
      'monitor_routing_apply',
      { mix: { kind: 'main' } },
    )
    const usb = monitor.usbChannels[0] as number
    const { setup } = await tool<{ setup: Setup }>(
      request,
      'capture_save_setup',
      {
        name: "ECM8000 on the monitor's block",
        mic: ECM8000,
        route: 'mixer',
        mixer: { input: usb },
        computer: { inputDevice: 'X-USB' },
      },
    )
    try {
      const block = `${Math.floor((usb - 1) / 8) * 8 + 1}-${Math.floor((usb - 1) / 8) * 8 + 8}`
      const before = await read(request, [`/config/routing/CARD/${block}`])
      const error = await refused(
        request,
        'capture_configure_mixer_input',
        { setupId: setup.id },
        409,
      )
      expect(error).toContain(`/config/routing/CARD/${block}`)
      expect(error).toContain('monitor')
      expect(await read(request, [`/config/routing/CARD/${block}`])).toEqual(
        before,
      )
    } finally {
      await tool(request, 'monitor_routing_release', { mix: { kind: 'main' } })
      await tool(request, 'capture_remove_setup', { setupId: setup.id })
    }
  })

  test('an XR18: the channel takes the input and a USB send carries its socket, then both go back', async ({
    request,
  }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    await connect(request, {
      kind: 'xair',
      host: '127.0.0.1',
      port: emulator.port,
    })
    // The practice mixer's setup is not on this console: nothing is written.
    expect(
      await refused(request, 'capture_configure_mixer_input', {
        setupId: 'behringer-ecm8000-mixer',
      }),
    ).toContain('connect it first')

    await tool(request, 'capture_save_setup', {
      name: 'ECM8000 through the XR18',
      mic: ECM8000,
      route: 'mixer',
      mixer: { input: 3, channel: 9, usbChannel: 12, gainDb: 24 },
      computer: { inputDevice: 'XR18' },
    })
    const addresses = [
      '/ch/09/config/insrc',
      '/routing/usb/12/src',
      '/routing/usb/12/pos',
      '/headamp/03/gain',
      '/ch/09/mix/lr',
    ]
    const before = await read(request, addresses)
    const configured = await tool<Configured>(
      request,
      'capture_configure_mixer_input',
      { setupId: 'behringer-ecm8000-mixer-2' },
    )
    expect(configured).toMatchObject({
      verified: true,
      channel: 9,
      usbChannel: 12,
      setup: { computer: { inputChannel: 12 } },
    })
    expect(await read(request, addresses)).toEqual([
      'In03',
      2,
      'AIN',
      24,
      false,
    ])
    await tool(request, 'capture_restore_mixer_input', {
      setupId: 'behringer-ecm8000-mixer-2',
    })
    expect(await read(request, addresses)).toEqual(before)
  })

  test('room_list_outputs reads the console, or lists a default catalogue without one', async ({
    request,
  }) => {
    const xr18 = await tool<{ live: boolean; outputs: Output[] }>(
      request,
      'room_list_outputs',
    )
    expect(xr18.live).toBe(true)
    expect(xr18.outputs.map((o) => o.label)).toEqual(
      expect.arrayContaining(['Main L', 'Bus 6', 'Main out 1 ← Main L']),
    )
    expect(xr18.outputs.filter((o) => o.group === 'physical')).toHaveLength(8)

    await connect(request, { kind: 'practice' })
    const x32 = await tool<{ live: boolean; outputs: Output[] }>(
      request,
      'room_list_outputs',
    )
    expect(x32.live).toBe(true)
    expect(x32.outputs.filter((o) => o.group === 'matrix')).toHaveLength(6)
    expect(x32.outputs.filter((o) => o.group === 'physical')).toHaveLength(38)
    expect(x32.outputs[0]?.ref.deviceId).toBeTruthy()

    await request.post('/api/mixing/disconnect')
    // Without a console: the saved console's usual outputs, not live.
    const offline = await tool<{ live: boolean; outputs: Output[] }>(
      request,
      'room_list_outputs',
    )
    expect(offline.live).toBe(false)
    expect(offline.outputs.filter((o) => o.group === 'matrix')).toHaveLength(6)
    const xr12 = await tool<{ live: boolean; outputs: Output[] }>(
      request,
      'room_list_outputs',
      { mixerType: 'xair', model: 'XR12' },
    )
    expect(xr12.live).toBe(false)
    expect(xr12.outputs.map((o) => o.label)).toContain('Aux out 2 ← Bus 2')
    expect(xr12.outputs.map((o) => o.label)).not.toContain('Aux out 3 ← Bus 3')
  })

  test('without a console the mixer input is refused, and view rights read setups but change none', async ({
    request,
  }) => {
    expect(
      await refused(
        request,
        'capture_configure_mixer_input',
        { setupId: 'behringer-ecm8000-mixer' },
        409,
      ),
    ).toContain('not connected')

    const quiet = await tool<{
      verdict: string
      suggestedGainDb?: number
      source: string
    }>(request, 'capture_level_check', {
      setupId: 'behringer-ecm8000-mixer',
      simulate: { levelDbfs: -40 },
    })
    expect(quiet).toMatchObject({
      verdict: 'low',
      suggestedGainDb: 58,
      source: 'simulated',
    })
    const hot = await tool<{ verdict: string; suggestedGainDb?: number }>(
      request,
      'capture_level_check',
      { setupId: 'behringer-ecm8000-mixer', simulate: { levelDbfs: -5 } },
    )
    expect(hot).toMatchObject({ verdict: 'hot', suggestedGainDb: 23 })
    const silent = await tool<{ verdict: string; advice: string }>(
      request,
      'capture_level_check',
      { setupId: 'behringer-ecm8000-mixer', simulate: { levelDbfs: -80 } },
    )
    expect(silent.verdict).toBe('no-signal')
    expect(silent.advice).toContain('phantom')
    const kept = await tool<{ setup: Setup & { lastLevelCheck?: object } }>(
      request,
      'capture_get_setup',
      { setupId: 'behringer-ecm8000-mixer' },
    )
    expect(kept.setup.lastLevelCheck).toMatchObject({
      verdict: 'no-signal',
      source: 'simulated',
    })

    const viewer = await playwrightRequest.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      expect((await setups(viewer)).map((s) => s.id)).toContain(
        'behringer-ecm8000-mixer',
      )
      for (const [name, input] of [
        ['capture_save_setup', { name: 'Nope' }],
        ['capture_remove_setup', { setupId: 'behringer-ecm8000-mixer' }],
        [
          'capture_configure_mixer_input',
          { setupId: 'behringer-ecm8000-mixer' },
        ],
        ['capture_restore_mixer_input', { setupId: 'behringer-ecm8000-mixer' }],
        ['capture_level_check', { setupId: 'behringer-ecm8000-mixer' }],
      ] as const) {
        const res = await viewer.post(`/api/mixing/tools/${name}`, {
          data: input,
        })
        expect(res.status(), name).toBe(403)
      }
    } finally {
      await viewer.dispose()
    }
  })
})
