import {
  startWingEmulator,
  type WingEmulator,
} from '@church-hub/mixer-osc/testing'
import { expect, test } from '@playwright/test'

import { runTool, tryTool } from './helpers/mixing-tool'
import { plugSoundCards } from './helpers/sound-cards'

/**
 * A WING's sound over its USB (T-438), on a WING simulated from Behringer's
 * document and a sound card with 48 inputs that isn't there: a recording
 * gets each channel's input on a send of its own, both sides of a stereo one,
 * never a send that carries a mix, and puts the patching back; channels play
 * from the computer and go back; a bus is heard in stereo; an agent listens to
 * one channel. Whatever ends, the WING is patched as it was.
 */

test.describe.configure({ mode: 'serial' })

interface Track {
  index: number
  name: string
  input: string
  channels: number[]
}
interface Recording {
  id: string
  status: string
  tracks: Track[]
}

let wing: WingEmulator

const CARD = { audioDevice: 'test:wing' }
const USB = Array.from({ length: 48 }, (_, i) => i + 1)

/** All of the WING's patching: what each output carries, what each channel takes, what each user signal gives. */
function patching() {
  const read = (path: string) => [path, wing.value(path)] as const
  return Object.fromEntries([
    ...USB.flatMap((n) => [
      read(`io/out/USB/${n}/grp`),
      read(`io/out/USB/${n}/in`),
    ]),
    ...USB.slice(0, 40).flatMap((n) => [
      read(`ch/${n}/in/conn/grp`),
      read(`ch/${n}/in/conn/in`),
      read(`ch/${n}/in/set/altsrc`),
    ]),
    ...USB.slice(0, 24).flatMap((n) => [
      read(`io/in/USR/${n}/user/grp`),
      read(`io/in/USR/${n}/user/in`),
      read(`io/in/USR/${n}/user/tap`),
    ]),
    ...USB.slice(0, 8).map((n) => read(`io/out/LCL/${n}/grp`)),
  ])
}
const sendOf = (usb: number) =>
  `${wing.value(`io/out/USB/${usb}/grp`)} ${wing.value(`io/out/USB/${usb}/in`)}`
const writesSince = (from: number) =>
  wing.writes.slice(from).map(({ path }) => path)

test.describe("Mixing: a Behringer WING's sound over USB", () => {
  test.beforeAll(async ({ request }) => {
    plugSoundCards([
      {
        id: 'wing',
        name: 'WING',
        inputs: 48,
        rate: 48_000,
        hz: 100,
        db: -20,
      },
    ])
    // Kept by the audio process until it is asked again.
    await runTool(request, 'osc_list_audio_devices', { refresh: true })
    wing = await startWingEmulator({ name: 'Main hall' })
    // Every channel off but five: a mic, stereo keys, two channels on one mic, and one that plays the computer.
    for (let ch = 1; ch <= 40; ch++) wing.move(`ch/${ch}/in/conn/grp`, 'OFF')
    const take = (ch: number, name: string, grp: string, input: number) => {
      wing.move(`ch/${ch}/name`, name)
      wing.move(`ch/${ch}/in/conn/in`, input)
      wing.move(`ch/${ch}/in/conn/grp`, grp)
    }
    take(1, 'Pastor', 'LCL', 3)
    take(2, 'Keys', 'A', 5)
    wing.move('io/in/A/5/mode', 'ST')
    wing.move('io/in/A/6/mode', 'ST')
    take(3, 'Pastor FX', 'LCL', 3)
    take(4, 'Playback', 'USB', 20)
    take(5, 'Choir', 'B', 1)
    // The livestream takes Main 1 on the first pair; a send already carries the choir.
    for (const n of USB) wing.move(`io/out/USB/${n}/grp`, 'OFF')
    for (const n of [1, 2]) {
      wing.move(`io/out/USB/${n}/in`, n)
      wing.move(`io/out/USB/${n}/grp`, 'MAIN')
    }
    wing.move('io/out/USB/30/in', 1)
    wing.move('io/out/USB/30/grp', 'B')
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'wing', host: '127.0.0.1', port: wing.port },
    })
    expect(res.status(), await res.text()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await tryTool(request, 'recording_stop', {})
    await request.post('/api/mixing/disconnect')
    plugSoundCards([])
    await wing.close()
  })

  test('says what each USB send carries, and which channels it is', async ({
    request,
  }) => {
    const usb = await runTool<{
      mixerType: string
      channelsOnUsb: number[]
      usbSends: { output: string; source: string }[]
      multitrackReady: boolean
    }>(request, 'usb_routing_get', {})
    expect(usb.mixerType).toBe('wing')
    expect(usb.channelsOnUsb).toEqual([4])
    expect(usb.usbSends).toHaveLength(48)
    expect(usb.usbSends[0]).toEqual({ output: 'USB 1', source: 'Main 1 L' })
    expect(usb.usbSends[2]).toEqual({ output: 'USB 3', source: 'OFF' })
    expect(usb.usbSends[29]).toEqual({
      output: 'USB 30',
      source: "AES50 B 1 → Ch 5 'Choir'",
    })
    expect(usb.multitrackReady).toBe(false)
  })

  test('records each input once, both sides of a stereo one, never on a send that carries a mix, and patches it back', async ({
    request,
  }) => {
    const before = patching()
    const from = wing.writes.length
    const asked = await runTool<{ status: string }>(
      request,
      'recording_start',
      { name: 'WING rehearsal', ...CARD },
    )
    expect(asked.status).toBe('needs_routing')
    expect(writesSince(from)).toEqual([])

    const { recording } = await runTool<{ recording: Recording }>(
      request,
      'recording_start',
      { name: 'WING rehearsal', routing: 'apply', ...CARD },
    )
    try {
      expect(
        recording.tracks.map(({ name, channels }) => ({ name, channels })),
      ).toEqual(
        expect.arrayContaining([
          { name: 'Pastor', channels: [1, 3] },
          { name: 'Keys L', channels: [2] },
          { name: 'Keys R', channels: [2] },
          { name: 'Choir', channels: [5] },
        ]),
      )
      expect(recording.tracks).toHaveLength(4)
      const bySend = Object.fromEntries(
        recording.tracks.map(({ name, index }) => [name, sendOf(index)]),
      )
      expect(bySend).toEqual({
        Pastor: 'LCL 3',
        'Keys L': 'A 5',
        'Keys R': 'A 6',
        Choir: 'B 1',
      })
      expect([sendOf(1), sendOf(2)]).toEqual(['MAIN 1', 'MAIN 2'])
      // Only what goes to the computer was touched.
      for (const path of writesSince(from)) {
        expect(path).toMatch(/^io\/out\/USB\//)
      }
    } finally {
      const stopped = await runTool<Recording>(request, 'recording_stop', {})
      expect(stopped.status).toBe('done')
    }
    expect(patching()).toEqual(before)
    await runTool(request, 'recording_delete', {
      recordingId: recording.id,
      confirm: true,
    })
  })

  test('plays channels from the computer, and puts their inputs back', async ({
    request,
  }) => {
    const before = patching()
    await runTool(request, 'usb_routing_set', {
      preset: 'playback',
      channels: [1, 2],
    })
    expect(wing.value('ch/1/in/conn/grp')).toBe('USB')
    expect(wing.value('ch/1/in/conn/in')).toBe(1)
    expect(wing.value('ch/2/in/conn/in')).toBe(2)
    expect(wing.value('ch/3/in/conn/grp')).toBe('LCL')
    await runTool(request, 'usb_routing_restore', {})
    expect(patching()).toEqual(before)
  })

  test('a channel switched to its alternative source is played and recorded by that one', async ({
    request,
  }) => {
    wing.move('ch/5/in/conn/altgrp', 'LCL')
    wing.move('ch/5/in/conn/altin', 7)
    wing.move('ch/5/in/set/altsrc', 1)
    const before = patching()
    const plan = await runTool<{
      multitrackChanges: { address: string; value: string | number }[]
    }>(request, 'usb_routing_get', {})
    expect(plan.multitrackChanges).toContainEqual(
      expect.objectContaining({ address: '/routing/usb/05/in', value: 7 }),
    )
    await runTool(request, 'usb_routing_set', {
      preset: 'playback',
      channels: [5],
    })
    expect(wing.value('ch/5/in/conn/altgrp')).toBe('USB')
    expect(wing.value('ch/5/in/conn/grp')).toBe('B')
    await runTool(request, 'usb_routing_restore', {})
    expect(wing.value('ch/5/in/conn/altgrp')).toBe('LCL')
    wing.move('ch/5/in/set/altsrc', 0)
    expect(patching()).toEqual({ ...before, 'ch/5/in/set/altsrc': 0 })
  })

  test('a bus is brought in stereo on two free sends, and released', async ({
    request,
  }) => {
    const before = patching()
    const mix = { kind: 'bus', number: 3 }
    const plan = await runTool<{ usbChannels: number[]; conflicts: unknown[] }>(
      request,
      'monitor_routing_plan',
      { mix },
    )
    expect(plan.usbChannels).toEqual([47, 48])
    expect(plan.conflicts).toEqual([])
    expect(patching()).toEqual(before)
    await runTool(request, 'monitor_routing_apply', { mix })
    expect([sendOf(47), sendOf(48)]).toEqual(['BUS 5', 'BUS 6'])
    // A recording that starts now leaves the monitor's sends alone.
    const usb = await runTool<{ multitrackChanges: { address: string }[] }>(
      request,
      'usb_routing_get',
      {},
    )
    expect(
      usb.multitrackChanges.filter(({ address }) =>
        /\/usb\/4[78]\//.test(address),
      ),
    ).toEqual([])
    await runTool(request, 'monitor_routing_release', { mix })
    expect(patching()).toEqual(before)
    const main = await runTool<{ usbChannels: number[]; changes: unknown[] }>(
      request,
      'monitor_routing_plan',
      { mix: { kind: 'main' } },
    )
    expect(main).toMatchObject({ usbChannels: [1, 2], changes: [] })
  })

  test('an agent listens to a channel before its fader and to a bus, and nothing people hear is touched', async ({
    request,
  }) => {
    const before = patching()
    const from = wing.writes.length
    const logged = async () => {
      const res = await request.get('/api/mixing/changes?limit=1')
      return (await res.json()).data.changes[0]?.id
    }
    const last = await logged()
    const heard = await runTool<{
      listeningTo: { what: string; usb?: number; point: string }[]
      missing: string[]
    }>(request, 'audio_listen', {
      sources: [{ channel: 1, point: 'pre-fader' }, { bus: 2 }, { main: true }],
      seconds: 1,
      ...CARD,
    })
    expect(heard.missing).toEqual([])
    expect(heard.listeningTo.map(({ point }) => point)).toEqual([
      'pre-fader',
      'mix',
      'mix',
      'mix',
      'mix',
    ])
    for (const path of writesSince(from)) {
      expect(path).toMatch(/^io\/(?:out\/USB|in\/USR)\//)
    }
    expect(writesSince(from).length).toBeGreaterThan(0)
    expect(patching()).toEqual(before)
    // Nothing changed in the end, so Changes doesn't list it.
    expect(await logged()).toBe(last)
  })
})
