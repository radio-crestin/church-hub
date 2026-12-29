// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.

import {
  pad2,
  pad3,
  WING_COLORS,
  WING_COUNTS,
  WING_DYNAMICS_MODELS,
  WING_EQ_MODELS,
  WING_FILTER_MODELS,
  WING_INSERT_SLOTS,
  WING_MIX_EQ_MODELS,
  WING_MODEL_PARAMS,
  WING_OUTPUT_SOURCES,
  WING_OUTPUTS,
  WING_PREAMPS,
  WING_RATIOS,
  WING_SOURCE_GROUPS,
  wingEffects,
} from './wing-constants.js'
import {
  type Codec,
  groupTagCodec,
  NAMED_MODEL,
  numberCodec,
  numberedCodec,
  switchCodec,
  textCodec,
  type WingBlock,
  type WingField,
  wordCodec,
} from './wing-field.js'
import { linear, logarithmic } from './wing-values.js'
import type {
  ParameterMetadata,
  ParameterType,
} from '../../device/device-driver.js'
import { pacer } from '../shared/pacer.js'
import { soloSwitches } from '../solo-switches.js'

const LEVEL: ParameterType = { kind: 'level', minDb: -90, maxDb: 10 }
const PAN = linear(-100, 100, 201)
const WIDTH = linear(-150, 150, 61)
/** The document's command tables print 0.44, its list of models .442. */
const Q = logarithmic(0.44, 10, 181)
const EQ_GAIN = linear(-15, 15, 301)
const EQ_FREQUENCY = logarithmic(20, 20000, 961)
const LOW_FREQUENCY = logarithmic(20, 2000, 641)
const HIGH_FREQUENCY = logarithmic(50, 20000, 833)
const KEY_FREQUENCY = logarithmic(20, 20000, 901)
const PERCENT = linear(0, 100, 101)

const CHANNEL_TAPS = ['IN', 'FILT', '3', '4', '5', 'PFL', 'AFL', 'POST']
const MIX_TAPS = ['BUS', 'DYN', 'PFL', 'AFL', 'EQ', 'INS2']
const KEY_FILTERS = ['Off', 'LP12', 'HP12', 'BP', 'NOTCH']
const KEY_FILTER_NAMES = { Off: 'OFF' }
const EQ_SLOPES = [
  'BW6',
  'BW12',
  'BS12',
  'LR12',
  'BW18',
  'BW24',
  'BS24',
  'LR24',
  'BW48',
  'LR48',
]

const numbered = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${prefix}.${i + 1}`)
const CHANNEL_KEYS = ['SELF', ...numbered('CH', WING_COUNTS.channel)]
const MIX_KEYS = [
  'SELF',
  ...numbered('BUS', WING_COUNTS.bus),
  ...numbered('MAIN', WING_COUNTS.main),
  ...numbered('MTX', WING_COUNTS.matrix),
  ...numbered('AUX', WING_COUNTS.auxin),
]

/** What a strip or section adds, in Church Hub's names under `own` and the WING's under `wing`. */
class Section {
  constructor(
    readonly fields: WingField[],
    private readonly own: string,
    private readonly wing: string,
    private readonly label: string,
    private readonly block?: WingBlock,
  ) {}

  /** The same strip, with its fields in a block that loads models: they exist while it holds the named one. */
  in(block: WingBlock): Section {
    return new Section(this.fields, this.own, this.wing, this.label, block)
  }

  private add(
    name: string,
    path: string,
    description: string,
    type: ParameterType,
    codec: Codec,
    extra: Partial<ParameterMetadata> = {},
  ): this {
    const address = `/${this.own}/${name}`
    this.fields.push({
      meta: {
        address,
        description: `${this.label} ${description}`,
        type,
        section: address.slice(1, address.lastIndexOf('/')),
        ...extra,
      },
      path: `${this.wing}/${path}`,
      ...(this.block && { block: this.block }),
      ...codec,
    })
    return this
  }

  switch(name: string, path: string, description: string, inverted = false) {
    const type: ParameterType = { kind: 'enum', values: ['OFF', 'ON'] }
    return this.add(name, path, description, type, switchCodec(inverted))
  }

  number(
    name: string,
    path: string,
    description: string,
    type: ParameterType,
    unit?: string,
  ) {
    return this.add(name, path, description, type, numberCodec, {
      ...(unit && { unit }),
    })
  }

  level(name: string, path: string, description: string) {
    return this.number(name, path, description, LEVEL, 'dB')
  }

  /** One word of the WING's; `names`: Church Hub's word for some of them (`SHV` → `LShv`). */
  word(
    name: string,
    path: string,
    description: string,
    words: readonly string[],
    names?: Record<string, string>,
  ) {
    const values = words.map((word) => names?.[word] ?? word)
    const type: ParameterType = { kind: 'enum', values }
    return this.add(name, path, description, type, wordCodec(names))
  }

  text(name: string, path: string, description: string) {
    return this.add(name, path, description, { kind: 'string' }, textCodec)
  }

  color(name: string, path: string) {
    const type: ParameterType = {
      kind: 'enum',
      values: [...WING_COLORS],
      scnIndex: true,
    }
    return this.add(name, path, 'color', type, numberedCodec(WING_COLORS))
  }

  groups(name: string, description: string, letter: 'D' | 'M', count: number) {
    const type: ParameterType = { kind: 'bitmap', bits: count }
    return this.add(
      name,
      'tags',
      description,
      type,
      groupTagCodec(letter, count),
    )
  }

  /** The settings of whichever model a block holds, in the order the WING lists them: named and scaled once it is known. */
  modelParams(name: string, path: string, description: string) {
    for (let n = 1; n <= WING_MODEL_PARAMS; n++) {
      // Any value of any model: its own scale is known once the WING says what the block holds.
      const type: ParameterType = {
        kind: 'linf',
        min: -100000,
        max: 100000,
        step: 0.001,
      }
      this.add(
        `${name}/${pad2(n)}`,
        `${path}/#${n}`,
        `${description} parameter ${n}`,
        type,
        numberCodec,
      )
    }
    return this
  }
}

/** The low and high band's types: a shelf or a cut by the side it is on, as an X Air names them. */
const lowTypes = { SHV: 'LShv', CUT: 'LCut' }
const highTypes = { SHV: 'HShv', CUT: 'HCut' }

/** An EQ as bands 1 (low) to last (high), the way an X32 and an X Air number them. */
function eq(
  strip: Section,
  models: string[],
  middleBands: number,
  types: string[],
) {
  strip
    .switch('eq/on', 'eq/on', 'EQ')
    .word('eq/mode', 'eq/mdl', 'EQ model', models)
  const std = strip.in('eq')
  std.number('eq/mix', 'eq/mix', 'EQ mix', linear(0, 125, 126), '%')
  const band = (
    n: number,
    wing: string,
    frequency: ParameterType,
    type: () => void,
  ) => {
    type()
    std
      .number(
        `eq/${n}/f`,
        `eq/${wing}f`,
        `EQ band ${n} frequency`,
        frequency,
        'Hz',
      )
      .number(`eq/${n}/g`, `eq/${wing}g`, `EQ band ${n} gain`, EQ_GAIN, 'dB')
      .number(`eq/${n}/q`, `eq/${wing}q`, `EQ band ${n} Q`, Q)
  }
  const last = middleBands + 2
  band(1, 'l', LOW_FREQUENCY, () =>
    std.word('eq/1/type', 'eq/leq', 'EQ band 1 type', types, lowTypes),
  )
  for (let n = 1; n <= middleBands; n++) {
    band(n + 1, String(n), EQ_FREQUENCY, () => {})
  }
  band(last, 'h', HIGH_FREQUENCY, () =>
    std.word(
      `eq/${last}/type`,
      'eq/heq',
      `EQ band ${last} type`,
      types,
      highTypes,
    ),
  )
  strip.modelParams('eq/par', 'eq', 'EQ')
}

function dynamics(strip: Section, keys: string[], taps: string[]) {
  strip
    .switch('dyn/on', 'dyn/on', 'compressor')
    .word('dyn/mode', 'dyn/mdl', 'compressor model', WING_DYNAMICS_MODELS)
    .word('dyn/keysrc', 'dynsc/src', 'compressor key source', keys)
    .word('dyn/keytap', 'dynsc/tap', 'compressor key tap', taps)
  strip
    .in('dyn')
    .number(
      'dyn/thr',
      'dyn/thr',
      'compressor threshold',
      linear(-60, 0, 121),
      'dB',
    )
    .word('dyn/ratio', 'dyn/ratio', 'compressor ratio', WING_RATIOS)
    .number('dyn/knee', 'dyn/knee', 'compressor knee', {
      kind: 'int',
      min: 0,
      max: 5,
    })
    .number(
      'dyn/mgain',
      'dyn/gain',
      'compressor gain',
      linear(-6, 12, 37),
      'dB',
    )
    .number(
      'dyn/attack',
      'dyn/att',
      'compressor attack',
      linear(0, 120, 121),
      'ms',
    )
    .number('dyn/hold', 'dyn/hld', 'compressor hold', linear(1, 200, 200), 'ms')
    .number(
      'dyn/release',
      'dyn/rel',
      'compressor release',
      logarithmic(4, 4000, 130),
      'ms',
    )
    .word('dyn/det', 'dyn/det', 'compressor detector', ['PEAK', 'RMS'])
    .word('dyn/env', 'dyn/env', 'compressor envelope', ['LIN', 'LOG'])
    .number('dyn/mix', 'dyn/mix', 'compressor mix', PERCENT, '%')
    .switch('dyn/auto', 'dyn/auto', 'compressor auto gain')
  strip
    .word(
      'dyn/filter/type',
      'dynsc/type',
      'compressor key filter',
      KEY_FILTERS,
      KEY_FILTER_NAMES,
    )
    .number(
      'dyn/filter/f',
      'dynsc/f',
      'compressor key filter frequency',
      KEY_FREQUENCY,
      'Hz',
    )
    .number('dyn/filter/q', 'dynsc/q', 'compressor key filter Q', Q)
    .modelParams('dyn/par', 'dyn', 'compressor')
}

/** A bus's, a main's and a channel's compressor can work on part of the spectrum only; an aux's can't. */
function crossover(strip: Section) {
  strip
    .word('dyn/xo/type', 'dynxo/type', 'compressor crossover', [
      'OFF',
      'LO',
      'HI',
      'S6',
      'S12',
      'PEAK',
    ])
    .number(
      'dyn/xo/f',
      'dynxo/f',
      'compressor crossover frequency',
      KEY_FREQUENCY,
      'Hz',
    )
    .number(
      'dyn/xo/q',
      'dynxo/q',
      'compressor crossover Q',
      logarithmic(0.4, 4, 121),
    )
    .number(
      'dyn/xo/depth',
      'dynxo/depth',
      'compressor crossover depth',
      linear(0, 20, 41),
      'dB',
    )
}

function gate(strip: Section) {
  strip
    .switch('gate/on', 'gate/on', 'gate')
    .word('gate/mode', 'gate/mdl', 'gate model', WING_DYNAMICS_MODELS)
    .word('gate/keysrc', 'gatesc/src', 'gate key source', CHANNEL_KEYS)
    .word('gate/keytap', 'gatesc/tap', 'gate key tap', CHANNEL_TAPS)
  strip
    .in('gate')
    .number('gate/thr', 'gate/thr', 'gate threshold', linear(-80, 0, 161), 'dB')
    .number('gate/range', 'gate/range', 'gate range', linear(3, 60, 115), 'dB')
    .number('gate/attack', 'gate/att', 'gate attack', linear(0, 120, 121), 'ms')
    .number('gate/hold', 'gate/hld', 'gate hold', linear(0, 200, 200), 'ms')
    .number(
      'gate/release',
      'gate/rel',
      'gate release',
      logarithmic(4, 4000, 130),
      'ms',
    )
    .number('gate/accent', 'gate/acc', 'gate accent', linear(0, 100, 21), '%')
    .word('gate/ratio', 'gate/ratio', 'gate ratio', [
      '1:1.5',
      '1:2',
      '1:3',
      '1:4',
      'gate',
    ])
  strip
    .word(
      'gate/filter/type',
      'gatesc/type',
      'gate key filter',
      KEY_FILTERS,
      KEY_FILTER_NAMES,
    )
    .number(
      'gate/filter/f',
      'gatesc/f',
      'gate key filter frequency',
      EQ_FREQUENCY,
      'Hz',
    )
    .number('gate/filter/q', 'gatesc/q', 'gate key filter Q', Q)
    .modelParams('gate/par', 'gate', 'gate')
}

/** Name, colour, mute, fader, pan and the DCA and mute groups, as every strip but a DCA has them. */
function desk(strip: Section) {
  strip
    .text('config/name', 'name', 'name')
    .color('config/color', 'col')
    .number('config/icon', 'icon', 'icon', { kind: 'int', min: 0, max: 999 })
    .switch('mix/on', 'mute', 'on (unmuted)', true)
    .level('mix/fader', 'fdr', 'fader')
    .number('mix/pan', 'pan', 'pan', PAN)
    .number('mix/width', 'wid', 'width', WIDTH, '%')
    .groups('grp/dca', 'DCA groups', 'D', WING_COUNTS.dca)
    .groups('grp/mute', 'mute groups', 'M', WING_COUNTS.muteGroup)
}

/** Which mains a strip feeds: Main 1 is "To main", as on the other mixers; 2-4 are extra. */
function toMains(strip: Section) {
  strip.switch('mix/lr', 'main/1/on', 'to Main 1')
  for (let n = 1; n <= WING_COUNTS.main; n++) {
    if (n > 1) strip.switch(`mix/m${n}/on`, `main/${n}/on`, `to Main ${n}`)
    strip
      .level(`mix/m${n}/level`, `main/${n}/lvl`, `to Main ${n} level`)
      .switch(`mix/m${n}/pre`, `main/${n}/pre`, `to Main ${n} pre fader`)
  }
}

/** A channel's sends: buses as `mix/01`-`16`, matrices as `mix/mx1`-`mx8`. */
function channelSends(strip: Section) {
  const send = (name: string, wing: string, to: string) =>
    strip
      .switch(`mix/${name}/on`, `send/${wing}/on`, `to ${to}`)
      .level(`mix/${name}/level`, `send/${wing}/lvl`, `to ${to} level`)
      .word(`mix/${name}/type`, `send/${wing}/mode`, `to ${to} tap`, [
        'PRE',
        'POST',
        'GRP',
      ])
      .number(`mix/${name}/pan`, `send/${wing}/pan`, `to ${to} pan`, PAN)
      .number(`mix/${name}/plink`, `send/${wing}/plink`, `to ${to} pan link`, {
        kind: 'int',
        min: 0,
        max: 2,
      })
  for (let b = 1; b <= WING_COUNTS.bus; b++)
    send(pad2(b), String(b), `Bus ${b}`)
  for (let m = 1; m <= WING_COUNTS.matrix; m++)
    send(`mx${m}`, `MX${m}`, `Matrix ${m}`)
}

function mixSends(strip: Section, buses: number) {
  const send = (name: string, wing: string, to: string) =>
    strip
      .switch(`mix/${name}/on`, `send/${wing}/on`, `to ${to}`)
      .level(`mix/${name}/level`, `send/${wing}/lvl`, `to ${to} level`)
      .switch(`mix/${name}/pre`, `send/${wing}/pre`, `to ${to} pre fader`)
  for (let b = 1; b <= buses; b++) send(pad2(b), String(b), `Bus ${b}`)
  for (let m = 1; m <= WING_COUNTS.matrix; m++)
    send(`mx${m}`, `MX${m}`, `Matrix ${m}`)
}

function inserts(strip: Section) {
  strip
    .switch('insert/on', 'preins/on', 'insert before the fader')
    .word(
      'insert/fxslot',
      'preins/ins',
      'insert effect before the fader',
      WING_INSERT_SLOTS,
      { NONE: 'OFF' },
    )
}

function postInsert(strip: Section) {
  strip
    .switch('insert/post/on', 'postins/on', 'insert after the fader')
    .word(
      'insert/post/fxslot',
      'postins/ins',
      'insert effect after the fader',
      WING_INSERT_SLOTS,
      { NONE: 'OFF' },
    )
}

/** A channel's and an aux's input: what it takes, its trim and polarity. */
function input(strip: Section) {
  strip
    .word('config/srcgrp', 'in/conn/grp', 'source group', WING_SOURCE_GROUPS)
    .number('config/srcin', 'in/conn/in', 'source number', {
      kind: 'int',
      min: 1,
      max: 64,
    })
    .word(
      'config/altgrp',
      'in/conn/altgrp',
      'alternative source group',
      WING_SOURCE_GROUPS,
    )
    .number('config/altin', 'in/conn/altin', 'alternative source number', {
      kind: 'int',
      min: 1,
      max: 64,
    })
    .switch('config/altsrc', 'in/set/altsrc', 'plays its alternative source')
    .number('preamp/trim', 'in/set/trim', 'trim', linear(-18, 18, 361), 'dB')
    .switch('preamp/invert', 'in/set/inv', 'polarity inverted')
}

function lowAndHighCut(strip: Section) {
  strip
    .switch('preamp/hpon', 'flt/lc', 'low cut')
    .number('preamp/hpf', 'flt/lcf', 'low cut frequency', LOW_FREQUENCY, 'Hz')
    .word('preamp/hpslope', 'flt/lcs', 'low cut slope', ['6', '12', '18', '24'])
    .switch('preamp/lpon', 'flt/hc', 'high cut')
    .number('preamp/lpf', 'flt/hcf', 'high cut frequency', HIGH_FREQUENCY, 'Hz')
    .word('preamp/lpslope', 'flt/hcs', 'high cut slope', ['6', '12'])
    .switch('tool/on', 'flt/tf', 'tone filter')
    .word('tool/mode', 'flt/mdl', 'tone filter model', WING_FILTER_MODELS)
  strip
    .in('tool')
    .number('tool/tilt', 'flt/tilt', 'tilt', linear(-6, 6, 49), 'dB')
}

function delay(
  strip: Section,
  wing: { on: string; mode: string; time: string },
) {
  strip
    .switch('delay/on', wing.on, 'delay')
    .word('delay/mode', wing.mode, 'delay unit', ['M', 'FT', 'MS', 'SMP'])
    .number('delay/time', wing.time, 'delay time', linear(0, 500, 5001))
}

const channelDelay = {
  on: 'in/set/dlyon',
  mode: 'in/set/dlymode',
  time: 'in/set/dly',
}
const mixDelay = { on: 'dly/on', mode: 'dly/mode', time: 'dly/dly' }

/** The number of each of a kind of strip, 1 first. */
const each = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

/** Fills `fields`, a strip at a time: a WING has some twelve thousand, too many for one go of the thread the slides share. */
function* buildFields(fields: WingField[]): Generator<void> {
  const strip = (own: string, wing: string, label: string) =>
    new Section(fields, own, wing, label)

  for (const n of each(WING_COUNTS.channel)) {
    const ch = strip(`ch/${pad2(n)}`, `ch/${n}`, `Ch ${n}`)
    desk(ch)
    input(ch)
    lowAndHighCut(ch)
    delay(ch, channelDelay)
    gate(ch)
    eq(ch, WING_EQ_MODELS, 4, ['PEQ', 'SHV'])
    dynamics(ch, CHANNEL_KEYS, CHANNEL_TAPS)
    crossover(ch)
    ch.switch('peq/on', 'peq/on', 'pre-send EQ')
    for (const band of each(3)) {
      ch.number(
        `peq/${band}/f`,
        `peq/${band}f`,
        `pre-send EQ band ${band} frequency`,
        logarithmic(20, 20000, 960),
        'Hz',
      )
        .number(
          `peq/${band}/g`,
          `peq/${band}g`,
          `pre-send EQ band ${band} gain`,
          EQ_GAIN,
          'dB',
        )
        .number(
          `peq/${band}/q`,
          `peq/${band}q`,
          `pre-send EQ band ${band} Q`,
          Q,
        )
    }
    inserts(ch)
    postInsert(ch)
    ch.word(
      'automix/group',
      'postins/mode',
      'automix group',
      ['FX', 'AUTO_X', 'AUTO_Y'],
      { FX: 'OFF', AUTO_X: 'X', AUTO_Y: 'Y' },
    ).number(
      'automix/weight',
      'postins/w',
      'automix weight',
      linear(-12, 12, 241),
      'dB',
    )
    toMains(ch)
    channelSends(ch)
    yield
  }

  for (const n of each(WING_COUNTS.auxin)) {
    const aux = strip(`auxin/${pad2(n)}`, `aux/${n}`, `Aux ${n}`)
    desk(aux)
    input(aux)
    delay(aux, channelDelay)
    eq(aux, WING_EQ_MODELS.slice(0, 6), 4, ['PEQ', 'SHV', 'CUT'])
    dynamics(aux, MIX_KEYS, CHANNEL_TAPS)
    inserts(aux)
    toMains(aux)
    channelSends(aux)
    yield
  }

  const mixTypes = ['PEQ', 'SHV', 'CUT', ...EQ_SLOPES]
  const mixStrip = (own: string, wing: string, label: string) => {
    const mix = strip(own, wing, label)
    desk(mix)
    mix
      .switch('config/mono', 'busmono', 'mono')
      .number('preamp/trim', 'in/set/trim', 'trim', linear(-18, 18, 361), 'dB')
      .switch('preamp/invert', 'in/set/inv', 'polarity inverted')
    delay(mix, mixDelay)
    eq(mix, WING_MIX_EQ_MODELS, 6, mixTypes)
    dynamics(mix, MIX_KEYS, MIX_TAPS)
    crossover(mix)
    inserts(mix)
    postInsert(mix)
    return mix
  }
  for (const n of each(WING_COUNTS.bus)) {
    const bus = mixStrip(`bus/${pad2(n)}`, `bus/${n}`, `Bus ${n}`)
    toMains(bus)
    mixSends(bus, WING_COUNTS.bus)
    yield
  }
  for (const n of each(WING_COUNTS.main)) {
    mixSends(mixStrip(`main/${n}`, `main/${n}`, `Main ${n}`), 0)
    yield
  }
  for (const n of each(WING_COUNTS.matrix)) {
    mixStrip(`mtx/${pad2(n)}`, `mtx/${n}`, `Matrix ${n}`)
    yield
  }
  for (const n of each(WING_COUNTS.dca)) {
    strip(`dca/${n}`, `dca/${n}`, `DCA ${n}`)
      .text('config/name', 'name', 'name')
      .color('config/color', 'col')
      .switch('on', 'mute', 'on (unmuted)', true)
      .level('fader', 'fdr', 'fader')
    yield
  }

  for (const slot of each(WING_COUNTS.fx)) {
    strip(`fx/${slot}`, `fx/${slot}`, `FX ${slot}`)
      .word('type', 'mdl', 'effect', wingEffects(slot))
      .number('mix', 'fxmix', 'mix', PERCENT, '%')
      .modelParams('par', '.', 'effect')
    yield
  }

  for (const { group, from, count } of WING_PREAMPS) {
    for (const n of each(count)) {
      const number = from + n - 1
      strip(
        `headamp/${pad3(number)}`,
        `io/in/${group}/${n}`,
        `Preamp ${group === 'LCL' ? n : `${group} ${n}`}`,
      )
        .number('gain', 'g', 'gain', linear(-3, 45.5, 98), 'dB')
        .switch('phantom', 'vph', '+48V')
        .word('srcmode', 'mode', 'source', ['M', 'ST', 'M/S'])
    }
  }

  for (const n of each(8)) {
    strip(`routing/aux-in/${pad2(n)}`, `io/in/AUX/${n}`, `Aux input ${n}`).word(
      'srcmode',
      'mode',
      'source',
      ['M', 'ST', 'M/S'],
    )
    yield
  }

  const mutes = strip('config/mute', 'mgrp', 'Mute group')
  for (const n of each(WING_COUNTS.muteGroup)) {
    mutes.switch(String(n), `${n}/mute`, `${n} muted`)
    yield
  }
  strip('config/solo', 'cfg/solo', 'Solo')
    .word('chmode', 'chtap', 'channel mode', ['PFL', 'AFL'])
    .word('busmode', 'bustap', 'bus mode', ['PFL', 'AFL'])
    .word('mainmode', 'maintap', 'main mode', ['PFL', 'AFL'])
    .word('mtxmode', 'mtxtap', 'matrix mode', ['PFL', 'AFL'])
    .word('source', 'mon', 'plays on', ['PH', 'SPK', 'PH+SPK'])
    .switch('mute', 'mute', 'muted')
  strip('config/solo', 'cfg/mon/1', 'Solo').level('level', '$lvl', 'level')
  strip('config/dca', 'cfg', 'DCA').switch(
    'mutes',
    'dcamgrp',
    'mutes its strips',
  )

  for (const { name, group, count, label } of WING_OUTPUTS) {
    for (const n of each(count)) {
      strip(
        `routing/${name}/${pad2(n)}`,
        `io/out/${group}/${n}`,
        `${label} ${n}`,
      )
        .word('grp', 'grp', 'source group', WING_OUTPUT_SOURCES)
        .number('in', 'in', 'source number', { kind: 'int', min: 1, max: 64 })
    }
  }
  // User signals: a strip's own sound (before or after its fader) as a source any output can carry.
  for (const n of each(24)) {
    strip(`routing/user/${pad2(n)}`, `io/in/USR/${n}/user`, `User signal ${n}`)
      .word('grp', 'grp', 'strip', ['OFF', 'CH', 'AUX', 'BUS', 'MAIN', 'MTX'])
      .number('in', 'in', 'strip number', { kind: 'int', min: 1, max: 40 })
      .word('tap', 'tap', 'tap', ['PRE', 'POST'])
      .word('lr', 'lr', 'side', ['L+R', 'L', 'R'])
    yield
  }

  const solo = strip('-stat/solosw', '', 'Solo')
  for (const { sw, address = '', label } of soloSwitches('wing')) {
    solo.switch(pad2(sw), wingStripPath(address), label)
  }
}

/** The `$solo` switch of a strip, by Church Hub's path (`/bus/01` → `bus/1/$solo`). */
function wingStripPath(address: string): string {
  const [, own = '', number = ''] = address.split('/')
  const wing = own === 'auxin' ? 'aux' : own
  return `${wing}/${Number(number)}/$solo`
}

interface Catalogue {
  fields: WingField[]
  parameters: ParameterMetadata[]
  byAddress: Map<string, WingField>
  byNode: Map<string, WingField[]>
  byPath: Map<string, WingField[]>
}

const built: Catalogue = {
  fields: [],
  parameters: [],
  byAddress: new Map(),
  byNode: new Map(),
  byPath: new Map(),
}

function addTo(
  groups: Map<string, WingField[]>,
  key: string,
  field: WingField,
) {
  const group = groups.get(key)
  if (group) group.push(field)
  else groups.set(key, [field])
}

function* build(): Generator<void> {
  const made: WingField[] = []
  const index = () => {
    for (const { path, ...field } of made.splice(0)) {
      const own = { ...field, path: path.replace(/^\/|\/\.(?=\/)/g, '') }
      built.fields.push(own)
      built.parameters.push(own.meta)
      built.byAddress.set(own.meta.address, own)
      addTo(built.byNode, own.meta.section, own)
      addTo(built.byPath, own.path, own)
    }
  }
  for (const _strip of buildFields(made)) {
    index()
    yield
  }
  index()
}

const building = build()

/** The whole of it: what isn't built yet is built now, in one go. */
function catalogue(): Catalogue {
  while (!building.next().done);
  return built
}

/** Builds the catalogue in pieces, before a connection first needs it. */
export async function prepareWingParameters(): Promise<void> {
  const pace = pacer()
  while (!building.next().done) await pace()
}

/** Every parameter Church Hub knows of a WING, in its own names, with the WING's path of each. */
export const wingFields = (): WingField[] => catalogue().fields
export const getWingParameters = (): ParameterMetadata[] =>
  catalogue().parameters
export const wingField = (address: string): WingField | undefined =>
  catalogue().byAddress.get(address)

/** A node's parameters (`ch/01/eq/1`), in its scene line's order. */
export const wingNodeFields = (node: string): WingField[] =>
  catalogue().byNode.get(node) ?? []
/** The parameters one of the WING's holds: a strip's tags are its DCA and its mute groups. */
export const wingFieldsAt = (path: string): WingField[] =>
  catalogue().byPath.get(path) ?? []

/** The model a parameter belongs to (`/ch/01/dyn/thr` is the WING's own compressor's), or null for one that is always there. */
export function wingNamedModelOf(
  address: string,
): { typeAddress: string; model: string } | null {
  const field = catalogue().byAddress.get(address)
  if (!field?.block) return null
  return {
    typeAddress: address.replace(
      new RegExp(`/${field.block}/.*$`),
      `/${field.block}/mode`,
    ),
    model: NAMED_MODEL[field.block],
  }
}

/** The nodes of a WING's scene: everything but its status (`/-stat`: what is soloed now). */
export function getWingNodePaths(): string[] {
  const nodes = new Set(catalogue().parameters.map((p) => p.section))
  return [...nodes].filter((node) => !node.startsWith('-'))
}
