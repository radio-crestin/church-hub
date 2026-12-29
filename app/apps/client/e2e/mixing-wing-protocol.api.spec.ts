import { OscClient, WingDriver } from '@church-hub/mixer-osc'
import {
  startWingEmulator,
  type WingEmulator,
  type WingEmulatorOptions,
} from '@church-hub/mixer-osc/testing'
import { expect, test } from '@playwright/test'

import { parseWingDefinitions } from '../../../packages/mixer-osc/src/drivers/wing/wing-definitions'
import { parseWingDump } from '../../../packages/mixer-osc/src/drivers/wing/wing-dump'
import {
  ChangeReader,
  ChannelReader,
  onChannel,
  type WingChange,
} from '../../../packages/mixer-osc/src/drivers/wing/wing-native'
import { wingFields } from '../../../packages/mixer-osc/src/drivers/wing/wing-parameters'
import { parseWingNumber } from '../../../packages/mixer-osc/src/drivers/wing/wing-values'
import { WingTree } from '../../../packages/mixer-osc/src/testing/wing/wing-tree'

/**
 * The WING's protocol (T-438), against Behringer's "WING Remote Protocols"
 * V3.1.0: the bytes the document prints, then the driver talking to a WING
 * simulated from the document's own tables (mixer-osc/src/testing/wing). No
 * real WING has been tried: what only one can prove is in
 * docs/mixing-wing.md.
 */

const hex = (text: string) => Buffer.from(text.replace(/\s/g, ''), 'hex')

test.describe("The document's own examples", () => {
  test('a dump reads as the paths it walks', () => {
    // §"Special Node Type/Arguments": /fx/1 ,s * and the start of /ch/1 ,s *.
    expect(
      Object.fromEntries(parseWingDump('fx/1', 'mdl=NONE,fxmix=100,')),
    ).toEqual({ 'fx/1/mdl': 'NONE', 'fx/1/fxmix': '100' })
    const channel = parseWingDump(
      'ch/1',
      "in.set.srcauto=0,trim=0.0,.conn.grp=LCL,in=1,..flt.lc=0,lcf=100.2,.clink=1,name=,fdr=-oo,peq.on=0,.gate.on=0,ratio='1:3',.main.1.on=1,lvl=0.0,.2.on=0,..send.1.on=0,.MX8.pan=0,..tapwid=100,postins.w=0.0,.tags=,",
    )
    expect(Object.fromEntries(channel)).toEqual({
      'ch/1/in/set/srcauto': '0',
      'ch/1/in/set/trim': '0.0',
      'ch/1/in/conn/grp': 'LCL',
      'ch/1/in/conn/in': '1',
      'ch/1/flt/lc': '0',
      'ch/1/flt/lcf': '100.2',
      'ch/1/clink': '1',
      'ch/1/name': '',
      'ch/1/fdr': '-oo',
      'ch/1/peq/on': '0',
      'ch/1/gate/on': '0',
      'ch/1/gate/ratio': '1:3',
      'ch/1/main/1/on': '1',
      'ch/1/main/1/lvl': '0.0',
      'ch/1/main/2/on': '0',
      'ch/1/send/1/on': '0',
      'ch/1/send/MX8/pan': '0',
      'ch/1/tapwid': '100',
      'ch/1/postins/w': '0.0',
      'ch/1/tags': '',
    })
    expect(['-oo', '10k02', '1k50', '-3.0'].map(parseWingNumber)).toEqual([
      -144, 10020, 1500, -3,
    ])
  })

  test('its descriptions of /$ctl/daw say each name, number, type and choices', () => {
    // §"OSC Tag Type 'blob'": the first four of the bytes /$ctl/daw ,b dd answers.
    const definitions = parseWingDefinitions(
      hex(`df0022df17c2423cb129d50000026f6e0a44415720454e41424c45004000000000
        00000001df0028df17c2424e5c7f34000004636f6e6e0a434f4e4e454354494f4e0050
        00020344494e000355534200df0027df17c242e5681680000004656d756c09454d554c
        4154494f4e00500002034d4355000348554900df0071df17c24242701ca9000006636f
        6e666967000050000402434314435553544f4d20434f4e54524f4c53204f4e4c59044d
        5354520a53494e474c45204d4355084d535452314558540e4d4355202b20455854454e
        444552084d53545232455854114d4355202b20327820455854454e444552de`),
    )
    expect(
      definitions.map(({ name, hash, kind, values }) => ({
        name,
        hash: hash.toString(16),
        kind,
        values,
      })),
    ).toEqual([
      { name: 'on', hash: '3cb129d5', kind: 'integer', values: undefined },
      { name: 'conn', hash: '4e5c7f34', kind: 'words', values: ['DIN', 'USB'] },
      { name: 'emul', hash: 'e5681680', kind: 'words', values: ['MCU', 'HUI'] },
      {
        name: 'config',
        hash: '42701ca9',
        kind: 'words',
        values: ['CC', 'MSTR', 'MSTR1EXT', 'MSTR2EXT'],
      },
    ])
    expect(definitions[0]).toMatchObject({
      longName: 'DAW ENABLE',
      min: 0,
      max: 1,
      parent: 0xdf17c242,
    })
  })

  test('its connection carries changes as numbers and values, with df escaped', () => {
    // §"Subscribing": a fader at -oo twice, then a mute; §"Sample transmit routine".
    const changes: WingChange[] = []
    const reader = new ChangeReader()
    for (const byte of hex(
      'd738ae75c2d5c3100000 d77e463474d5c3100000 d7f50f69f801 d726855cd301',
    ))
      reader.take(byte, (change) => changes.push(change))
    expect(changes).toEqual([
      { hash: 0x38ae75c2, value: '-144' },
      { hash: 0x7e463474, value: '-144' },
      { hash: 0xf50f69f8, value: 1 },
      { hash: 0x26855cd3, value: 1 },
    ])
    const sent = [
      [0, 'd702dfaf0e02', 'dfd0d702dfaf0e02'],
      [1, 'd702dfdf0e02', 'dfd1d702dfdf0e02'],
      [0, 'd702dfd10e02', 'dfd0d702dfded10e02'],
    ] as const
    for (const [channel, data, wire] of sent) {
      expect(onChannel(channel, hex(data)).toString('hex')).toBe(wire)
      const got: number[] = []
      new ChannelReader().read(hex(wire), (at, byte) => {
        expect(at).toBe(channel)
        got.push(byte)
      })
      expect(Buffer.from(got).toString('hex')).toBe(data)
    }
  })

  test("every parameter is at a path the document's tables have", () => {
    const { leaves } = new WingTree()
    const numbered = /\/#\d+$/
    // An aux's compressor starts on another model: the document lists that one's.
    const auxCompressor =
      /^aux\/\d\/dyn\/(thr|ratio|knee|att|hld|rel|det|env|auto)$/
    const unknown = wingFields()
      .map(({ path }) => path)
      .filter((path) => !numbered.test(path) && !auxCompressor.test(path))
      .filter((path) => !leaves.has(path))
    expect(unknown).toEqual([])
  })
})

async function connected(options?: WingEmulatorOptions) {
  const wing = await startWingEmulator(options)
  const driver = new WingDriver()
  await driver.connect({ ip: wing.ip, port: wing.port })
  const changes = new Map<string, string | number>()
  return { wing, driver, changes }
}

test.describe('The driver and a simulated WING', () => {
  let wing: WingEmulator
  let driver: WingDriver
  let changes: Map<string, string | number>

  const follow = () =>
    driver.startMonitoring(({ address, value }) => changes.set(address, value))
  const scene = async (...nodes: string[]) =>
    driver.getSnapshotScnNodes(nodes.map((node) => `/${node}`))

  test.afterEach(async () => {
    await driver.disconnect()
    await wing.close()
  })

  test('says which WING it is', async () => {
    ;({ wing, driver, changes } = await connected({
      model: 'wing-rack',
      name: 'Hall',
      firmware: '3.0.6',
    }))
    expect(await driver.getInfo()).toEqual({
      serverName: 'Hall',
      consoleModel: 'WING Rack',
      consoleVersion: '3.0.6',
    })
  })

  test('writes each control in the units and words the WING has for it', async () => {
    ;({ wing, driver, changes } = await connected())
    wing.move('ch/2/tags', 'band,#D9,#M2')
    // Church Hub's name and value → the WING's path and value.
    const writes: [string, string | number, string, string | number][] = [
      ['/ch/02/mix/fader', -7.5, 'ch/2/fdr', -7.5],
      ['/ch/02/mix/fader', -90, 'ch/2/fdr', -144],
      ['/ch/02/mix/on', 'OFF', 'ch/2/mute', 1],
      ['/ch/02/mix/on', 'ON', 'ch/2/mute', 0],
      ['/ch/02/mix/pan', -30, 'ch/2/pan', -30],
      ['/ch/02/config/name', 'Pastor', 'ch/2/name', 'Pastor'],
      ['/ch/02/config/color', 'Red', 'ch/2/col', 9],
      ['/ch/02/eq/1/type', 'LShv', 'ch/2/eq/leq', 'SHV'],
      ['/ch/02/eq/3/g', 4.5, 'ch/2/eq/2g', 4.5],
      ['/ch/02/eq/6/g', -3, 'ch/2/eq/hg', -3],
      ['/ch/02/gate/thr', -42, 'ch/2/gate/thr', -42],
      ['/ch/02/dyn/ratio', '4.0', 'ch/2/dyn/ratio', '4.0'],
      ['/ch/02/mix/03/level', -12, 'ch/2/send/3/lvl', -12],
      ['/ch/02/mix/mx8/on', 'ON', 'ch/2/send/MX8/on', 1],
      ['/ch/02/mix/m4/on', 'ON', 'ch/2/main/4/on', 1],
      ['/ch/02/preamp/hpon', 'ON', 'ch/2/flt/lc', 1],
      ['/ch/02/insert/fxslot', 'FX9', 'ch/2/preins/ins', 'FX9'],
      ['/ch/02/automix/group', 'X', 'ch/2/postins/mode', 'AUTO_X'],
      ['/bus/16/eq/8/type', 'HCut', 'bus/16/eq/heq', 'CUT'],
      ['/main/3/mix/fader', -20, 'main/3/fdr', -20],
      ['/dca/12/on', 'OFF', 'dca/12/mute', 1],
      ['/config/mute/8', 'ON', 'mgrp/8/mute', 1],
      ['/headamp/024/gain', 20, 'io/in/LCL/24/g', 20],
      ['/headamp/101/phantom', 'ON', 'io/in/A/1/vph', 1],
      ['/routing/usb/48/grp', 'MAIN', 'io/out/USB/48/grp', 'MAIN'],
      ['/-stat/solosw/49', 'ON', 'bus/1/$solo', 1],
    ]
    for (const [address, value, path, sent] of writes) {
      const taken = await driver.setParameter(address, value)
      const last = wing.writes.at(-1)
      expect(last?.path, address).toBe(path)
      if (typeof sent === 'number')
        expect(last?.value, address).toBeCloseTo(sent, 3)
      else expect(last?.value, address).toBe(sent)
      if (typeof value === 'number')
        expect(Math.abs(Number(taken.value) - value), address).toBeLessThan(0.3)
      else expect(taken.value, address).toBe(value)
    }
    // DCA and mute groups are tags: a write keeps the others, the band's own among them.
    await driver.setParameter('/ch/02/grp/dca', 0b101)
    expect(wing.value('ch/2/tags')).toBe('band,#M2,#D1,#D3')
    expect(await scene('ch/02/grp')).toEqual([
      '/ch/02/grp %0000000000000101 %00000010',
    ])
  })

  test('reads the whole mixer, and puts it back on another', async () => {
    ;({ wing, driver, changes } = await connected())
    wing.move('ch/7/name', 'Lead Vox, left')
    wing.move('ch/7/fdr', -5)
    wing.move('ch/7/eq/3f', 2500)
    wing.move('ch/7/dyn/mdl', '76LA')
    wing.move('ch/7/dyn/in', -20)
    wing.move('fx/4/mdl', 'HALL')
    wing.move('fx/4/dcy', 1.8)
    const lines = await driver.getSnapshotScn()
    const line = (node: string) => lines.find((l) => l.startsWith(`${node} `))
    expect(line('/ch/07/config')).toContain('"Lead Vox, left"')
    expect(line('/ch/07/mix')).toContain('/ch/07/mix ON -5.0')
    // The compressor holds another model: its own controls are in `par`, the named ones aren't there.
    expect(line('/ch/07/dyn')).toMatch(/^\/ch\/07\/dyn OFF 76LA SELF IN( ~)+$/)
    expect(line('/ch/07/dyn/par')).toBeDefined()

    const other = await connected()
    await other.driver.pushSnapshotScn(
      lines.filter((l) => /^\/(ch\/07|fx\/4)\b/.test(l)),
    )
    for (const path of [
      'ch/7/name',
      'ch/7/fdr',
      'ch/7/eq/3f',
      'ch/7/dyn/mdl',
      'ch/7/dyn/in',
      'fx/4/mdl',
      'fx/4/dcy',
    ])
      expect(other.wing.value(path), path).toEqual(wing.value(path))
    await other.driver.disconnect()
    await other.wing.close()
  })

  test('hears what others change, without taking the one OSC subscription', async () => {
    ;({ wing, driver, changes } = await connected())
    follow()
    await expect.poll(() => wing.connections).toBe(1)
    wing.move('ch/1/fdr', -12)
    wing.move('ch/40/mute', 1)
    wing.move('ch/5/tags', '#D16,#M8')
    wing.move('ch/9/dyn/ratio', '5.0')
    wing.move('bus/2/eq/lf', 80)
    wing.move('main/2/$solo', 1)
    await expect
      .poll(() => Object.fromEntries(changes), { timeout: 15_000 })
      .toMatchObject({
        '/ch/01/mix/fader': -12,
        '/ch/40/mix/on': 'OFF',
        '/ch/05/grp/dca': 1 << 15,
        '/ch/05/grp/mute': 1 << 7,
        '/ch/09/dyn/ratio': '5.0',
        '/-stat/solosw/66': 'ON',
      })
    expect(wing.hasSubscriber).toBe(false)
  })

  test('its connection locked: changes come over OSC, and over its own again once it is back', async () => {
    ;({ wing, driver, changes } = await connected({ locked: true }))
    follow()
    await expect.poll(() => wing.hasSubscriber).toBe(true)
    wing.move('ch/3/fdr', -4)
    wing.move('ch/3/eq/2g', 6)
    wing.move('ch/3/dyn/ratio', '3.0')
    await expect
      .poll(() => Object.fromEntries(changes))
      .toEqual({
        '/ch/03/mix/fader': -4,
        '/ch/03/eq/3/g': 6,
        '/ch/03/dyn/ratio': '3.0',
      })
  })

  test('its connection let in and ended late, each time: changes are missed once, until they come over OSC', async () => {
    ;({ wing, driver, changes } = await connected({
      locked: true,
      refusesAfter: 60_000,
    }))
    let missed = 0
    driver.startMonitoring(
      ({ address, value }) => changes.set(address, value),
      () => missed++,
    )
    // Its parameters' numbers are said: nothing more is asked. Only then would the subscription be let go.
    let asked = -1
    await expect
      .poll(
        () => wing.asked.length === asked || void (asked = wing.asked.length),
        {
          intervals: [300],
          timeout: 30_000,
        },
      )
      .toBe(true)
    wing.dropConnections()
    await expect.poll(() => missed).toBe(1)
    await expect.poll(() => wing.hasSubscriber).toBe(true)
    await expect.poll(() => wing.accepted).toBe(2)
    wing.dropConnections()
    await expect.poll(() => wing.accepted).toBe(3)
    wing.move('ch/3/fdr', -4)
    await expect.poll(() => changes.get('/ch/03/mix/fader')).toBe(-4)
    expect(missed).toBe(1)
  })

  test('a strip asked for its contents and its controls at once: each answer goes to its own question, whichever comes first', async () => {
    ;({ wing, driver, changes } = await connected())
    const osc = new OscClient(wing.ip, wing.port)
    await osc.bind()
    try {
      const contents = osc.request('/ch/13', 5000, '*')
      const controls = osc.request('/ch/13', 5000, Buffer.from([0xdd]))
      // Its contents go out only once its controls were said.
      wing.onRead = async () => void (await controls)
      expect((await contents).args[0]).toContain('fdr=')
      expect(Buffer.isBuffer((await controls).args[0])).toBe(true)
    } finally {
      osc.close()
    }
  })

  test("an effect's controls are the ones the WING says it has", async () => {
    ;({ wing, driver, changes } = await connected())
    // A model of a newer firmware, in no list of Church Hub's.
    wing.tree.addModel('dyn', 'NEWCOMP', [
      { k: 'squash', t: 'linf', min: 0, max: 10, steps: 101, label: 'squash' },
      { k: 'tone', t: 'str', values: ['DARK', 'BRIGHT'], label: 'tone' },
    ])
    wing.move('ch/1/dyn/mdl', 'NEWCOMP')
    expect((await driver.getParameter('/ch/01/dyn/mode')).value).toBe('NEWCOMP')
    expect((await driver.setParameter('/ch/01/dyn/par/01', 4.2)).value).toBe(
      4.2,
    )
    expect(wing.writes.at(-1)?.path).toBe('ch/1/dyn/squash')
    await driver.setParameter('/ch/01/dyn/par/02', 'BRIGHT')
    expect(wing.value('ch/1/dyn/tone')).toBe('BRIGHT')
    // The WING's own compressor isn't there now: its controls are refused, not written to another's.
    const before = wing.writes.length
    await expect(driver.setParameter('/ch/01/dyn/thr', -20)).rejects.toThrow(
      /NEWCOMP/,
    )
    await expect(driver.setParameter('/ch/01/dyn/par/03', 1)).rejects.toThrow(
      /no parameter 3/,
    )
    expect(wing.writes).toHaveLength(before)
  })

  test('meters stream while watched, by strip, with what the compressor takes away', async () => {
    ;({ wing, driver, changes } = await connected())
    follow()
    await expect.poll(() => wing.connections).toBe(1)
    wing.levels.set(1, -18)
    const levels = new Map<string, number>()
    driver.meterState.onUpdate((_address, bank) => {
      for (const { label, sample } of bank.channels)
        levels.set(label, sample.db)
    })
    expect(wing.metersSent.size).toBe(0)
    driver.startMeters()
    await expect.poll(() => levels.get('ch/01')).toBe(-18)
    expect(levels.get('ch/02')).toBe(-100)
    // A quarter of the 20 dB a compressor can take away.
    expect(levels.get('comp/ch/01')).toBe(-5)
    expect(levels.has('main/1/L')).toBe(true)
    expect(levels.has('mtx/08/R')).toBe(true)
    driver.startRta()
    await expect.poll(() => driver.rtaState.getCurrent()?.bins.length).toBe(120)
  })
})
