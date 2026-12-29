// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
// The parameters of the simulated WING, from Behringer's document alone (wing-protocol.json: its command tables and its
// list of effects and plugins, read from the PDF by script; channel-default.txt: the dump of a channel it prints).
// Nothing here comes from the driver, so a mistake there about the WING shows as a difference.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const fileOf = (name: string) => readFileSync(join(HERE, name), 'utf8')
const channelDefault = fileOf('channel-default.txt')
const protocol = JSON.parse(fileOf('wing-protocol.json'))

interface Command {
  t: string
  range?: number[]
  steps?: number
  chars?: number
  values?: string[]
  values9?: string[]
  ro?: number
  d?: string
}

interface ModelParam {
  k: string
  t: string
  min?: number
  max?: number
  steps?: number
  unit?: string
  label?: string
  values?: string[]
}

export type LeafKind =
  | 'linear'
  | 'log'
  | 'fader'
  | 'integer'
  | 'words'
  | 'numbers'
  | 'text'

export interface Leaf {
  path: string
  name: string
  kind: LeafKind
  value: number | string
  min: number
  max: number
  steps: number
  unit: string
  values: string[]
  readonly: boolean
  longName: string
}

const COMMANDS = protocol.commands as Record<string, Command>
const MODELS = protocol.models as Record<
  string,
  Record<string, { params: ModelParam[] }>
>

const UNIT = /\((dB|%|ms|Hz)\)/

/** How the document's F reads: a fader, a scale in octaves (frequencies, Q, releases), else an even one. */
function floatKind(path: string, command: Command): LeafKind {
  if (command.range?.[0] === -144) return 'fader'
  const isLog =
    /\(Hz\)|frequency/.test(command.d ?? '') || /q$|\/rel$/.test(path)
  return isLog ? 'log' : 'linear'
}

function leafOf(path: string, command: Command): Leaf {
  const [min = 0, max = 0] = command.range ?? []
  const kind: LeafKind =
    command.t === 'F'
      ? floatKind(path, command)
      : command.t === 'I'
        ? 'integer'
        : command.values
          ? 'words'
          : 'text'
  const values =
    /^fx\/(9|1\d)\/mdl$/.test(path) && command.values9
      ? command.values9
      : (command.values ?? [])
  return {
    path,
    name: path.slice(path.lastIndexOf('/') + 1),
    kind,
    value:
      kind === 'text'
        ? ''
        : kind === 'words'
          ? (values[0] ?? '')
          : startOf(min, max),
    min,
    max,
    steps: command.steps ?? 0,
    unit: UNIT.exec(command.d ?? '')?.[1] ?? '',
    values,
    readonly: command.ro === 1,
    longName: (command.d ?? '')
      .replace(/\[RO\].*/, '')
      .trim()
      .toUpperCase(),
  }
}

const startOf = (min: number, max: number) =>
  min === -144 ? -144 : min <= 0 && max >= 0 ? 0 : min

/** The document lists the first of a series (`/ch/1`, N 1..40): how many there are, its own footnotes set right. */
const COUNTS: Record<string, number> = { 'io/in/LCL': 24, 'io/out/AUX': 8 }

function seriesOf(): Map<string, number> {
  const series = new Map<string, number>()
  for (const [path, command] of Object.entries(COMMANDS)) {
    if (command.t !== 'N' || !command.range) continue
    const parent = path.slice(1, path.lastIndexOf('/'))
    const first = path.slice(path.lastIndexOf('/') + 1)
    if (first === '1' || first === 'MX<x>')
      series.set(
        `${parent}/${first}`,
        COUNTS[parent] ?? (command.range[1] as number),
      )
  }
  return series
}

/** Every path the document's `/ch/1/send/MX<x>/on` stands for. */
function expand(path: string, series: Map<string, number>): string[] {
  const parts = path.split('/')
  let made = ['']
  let pattern = ''
  for (const part of parts) {
    pattern = pattern ? `${pattern}/${part}` : part
    const count = series.get(pattern)
    const names = count
      ? Array.from({ length: count }, (_, i) =>
          part === '1' ? String(i + 1) : `MX${i + 1}`,
        )
      : [part]
    made = made.flatMap((base) =>
      names.map((name) => (base ? `${base}/${name}` : name)),
    )
  }
  return made
}

/** The blocks that load models: the parameters the document lists beside `mdl` are those of the first one it names. */
const BLOCKS: Record<string, { models: string; shared: string[] }> = {
  gate: { models: 'dyn', shared: ['on', 'mdl'] },
  dyn: { models: 'dyn', shared: ['on', 'mdl'] },
  eq: { models: 'eq', shared: ['on', 'mdl', '$solo', '$solobd'] },
  flt: {
    models: 'flt',
    shared: ['lc', 'lcf', 'lcs', 'hc', 'hcf', 'hcs', 'tf', 'mdl'],
  },
  fx: {
    models: 'fx',
    shared: ['mdl', 'fxmix', '$esrc', '$emode', '$a_chn', '$a_pos'],
  },
}

function modelLeaf(node: string, param: ModelParam): Leaf {
  const kinds: Record<string, LeafKind> = {
    linf: 'linear',
    logf: 'log',
    int: 'integer',
    str: 'words',
    flt: 'numbers',
    fader: 'fader',
  }
  const kind = kinds[param.t] ?? 'linear'
  const { min = 0, max = 1, values = [] } = param
  return {
    path: `${node}/${param.k}`,
    name: param.k,
    kind,
    value:
      kind === 'words' || kind === 'numbers'
        ? (values[0] ?? '')
        : startOf(min, max),
    min,
    max,
    steps: param.steps ?? 0,
    unit: param.unit ?? '',
    values,
    readonly: false,
    longName: (param.label ?? '').toUpperCase(),
  }
}

/** The dump the document prints of a channel as it starts, by the path below the channel. */
function channelDefaults(): Map<string, string> {
  const values = new Map<string, string>()
  const at: string[] = []
  for (const part of channelDefault.trim().split(/,(?!$)/)) {
    const [, dots = '', name = '', value = ''] =
      /^(\.*)([^=]*)=?(.*?),?$/.exec(part) ?? []
    for (let i = 0; i < dots.length; i++) at.pop()
    const steps = name.split('.')
    const leaf = steps.pop() ?? ''
    at.push(...steps)
    values.set([...at, leaf].join('/'), value.replace(/^'|'$/g, ''))
  }
  return values
}

/** A number as the document writes them: -oo, 10k02, 1k50. */
export function readNumber(text: string): number {
  if (text === '-oo') return -144
  const kilo = /^(\d+)k(\d*)$/.exec(text)
  return kilo ? Number(`${kilo[1]}.${kilo[2] || 0}`) * 1000 : Number(text)
}

export class WingTree {
  readonly leaves = new Map<string, Leaf>()

  constructor() {
    const series = seriesOf()
    for (const [path, command] of Object.entries(COMMANDS)) {
      if (command.t === 'N') continue
      for (const own of expand(path.slice(1), series))
        this.leaves.set(own, leafOf(own, command))
    }
    const defaults = channelDefaults()
    for (const leaf of this.leaves.values()) {
      const below = leaf.path.replace(/^(ch|aux|bus|main|mtx)\/\d+\//, '')
      const start = defaults.get(below)
      if (start !== undefined && below !== leaf.path) this.put(leaf, start)
      if (/^(ch|aux)\/\d+\/in\/conn\/in$/.test(leaf.path))
        this.put(leaf, leaf.path.split('/')[1] as string)
      if (/^aux\/\d+\/in\/conn\/grp$/.test(leaf.path)) this.put(leaf, 'AUX')
    }
  }

  /** Sets a value as the mixer keeps it: within its range, on one of its steps, a word of its list. False: refused. */
  put(leaf: Leaf, value: number | string): boolean {
    if (leaf.kind === 'text') {
      leaf.value = String(value)
      return true
    }
    if (leaf.kind === 'words' || leaf.kind === 'numbers') {
      const word =
        typeof value === 'number' && leaf.kind === 'words'
          ? leaf.values[value]
          : leaf.values.find(
              (v) =>
                v.toLowerCase() === String(value).toLowerCase() ||
                (leaf.kind === 'numbers' && Number(v) === Number(value)),
            )
      if (word === undefined) return false
      leaf.value = word
      if (leaf.name === 'mdl') this.load(leaf)
      return true
    }
    const number = typeof value === 'number' ? value : readNumber(value)
    if (!Number.isFinite(number)) return false
    leaf.value = onStep(leaf, number)
    return true
  }

  /** The block's parameters become those of the model it now holds, at their start. */
  private load(mdl: Leaf): void {
    const node = mdl.path.slice(0, mdl.path.lastIndexOf('/'))
    const block = node.startsWith('fx/') ? 'fx' : (node.split('/').pop() ?? '')
    const known = BLOCKS[block]
    if (!known) return
    const model = MODELS[known.models]?.[String(mdl.value)]
    for (const { path, name } of this.children(node)) {
      if (!known.shared.includes(name)) this.leaves.delete(path)
    }
    // The model the command tables describe, by their own list for this kind of strip.
    const table = `/${node.replace(/^(\w+)\/\d+/, '$1/1')}/`
    const documented = ['GATE', 'COMP', 'STD', 'TILT'].includes(
      String(mdl.value),
    )
      ? Object.entries(COMMANDS).filter(
          ([path]) =>
            path.startsWith(table) &&
            !known.shared.includes(path.slice(table.length)),
        )
      : []
    const own =
      documented.length > 1
        ? documented.map(([path, command]) =>
            leafOf(`${node}/${path.slice(table.length)}`, command),
          )
        : (model?.params ?? []).map((param) => modelLeaf(node, param))
    for (const leaf of own) this.leaves.set(leaf.path, leaf)
  }

  /** A model the document doesn't have, as a newer firmware would bring. */
  addModel(kind: string, name: string, params: ModelParam[]): void {
    const models = MODELS[kind]
    if (models) models[name] = { params }
    for (const leaf of this.leaves.values()) {
      const isBlock =
        kind === 'fx' ? /^fx\/\d+\/mdl$/ : new RegExp(`/${kind}/mdl$`)
      if (isBlock.test(leaf.path) && !leaf.values.includes(name))
        leaf.values = [...leaf.values, name]
    }
  }

  children(node: string): Leaf[] {
    const prefix = `${node}/`
    return [...this.leaves.values()].filter(
      ({ path }) =>
        path.startsWith(prefix) && !path.slice(prefix.length).includes('/'),
    )
  }

  /** The names right below a node, parameters and nodes. */
  below(node: string): { name: string; leaf: Leaf | null }[] {
    const prefix = node ? `${node}/` : ''
    const names = new Map<string, Leaf | null>()
    for (const leaf of this.leaves.values()) {
      if (!leaf.path.startsWith(prefix)) continue
      const [name = '', ...rest] = leaf.path.slice(prefix.length).split('/')
      if (!names.has(name)) names.set(name, rest.length ? null : leaf)
    }
    return [...names].map(([name, leaf]) => ({ name, leaf }))
  }
}

function onStep({ kind, min, max, steps }: Leaf, value: number): number {
  const low = Math.min(min, max)
  const held = Math.min(Math.max(value, low), Math.max(min, max))
  if (kind === 'integer') return Math.round(held)
  if (kind === 'fader') return faderStep(held)
  if (steps < 2) return held
  if (kind === 'log') {
    const span = Math.log(max / min)
    const step = Math.round((Math.log(held / min) / span) * (steps - 1))
    return min * Math.exp((span * step) / (steps - 1))
  }
  const size = (max - min) / (steps - 1)
  return min + Math.round((held - min) / size) * size
}

/** The fader's law, from the raw positions the document prints beside its levels (0.75 is 0 dB, 0.675 is -3). */
const LAW: [number, number][] = [
  [0, -90],
  [0.0625, -60],
  [0.25, -30],
  [0.5, -10],
  [1, 10],
]

export function faderPosition(db: number): number {
  if (db <= -90) return 0
  const at = LAW.findIndex(([, level]) => db <= level)
  const [x1, y1] = LAW[at === -1 ? 4 : at] as [number, number]
  const [x0, y0] = LAW[(at === -1 ? 4 : at) - 1] as [number, number]
  return Math.min(1, x0 + ((db - y0) / (y1 - y0)) * (x1 - x0))
}

/** 1024 positions: the level the mixer keeps is the nearest one's. */
function faderStep(db: number): number {
  const position = Math.round(faderPosition(db) * 1023) / 1023
  if (position === 0) return -144
  const at = LAW.findIndex(([x]) => position <= x)
  const [x1, y1] = LAW[at] as [number, number]
  const [x0, y0] = LAW[at - 1] as [number, number]
  return y0 + ((position - x0) / (x1 - x0)) * (y1 - y0)
}

/** A value's text, as the document's replies print them: -oo, -3.0, 100.2, 10k02, 1.00. */
export function textOf({ kind, value, steps, min, max, unit }: Leaf): string {
  if (typeof value === 'string') return value
  if (kind === 'integer') return String(value)
  if (kind === 'fader') return value <= -144 ? '-oo' : value.toFixed(1)
  if (kind === 'log') {
    if (value >= 1000 && unit === 'Hz') {
      const [whole, part] = (value / 1000).toFixed(2).split('.')
      return `${whole}k${part}`
    }
    if (unit === 'ms') return value.toFixed(value < 100 ? 1 : 0)
    return value.toFixed(value < 20 ? 2 : 1)
  }
  const size = steps > 1 ? (max - min) / (steps - 1) : 1
  return value.toFixed(size >= 1 ? 0 : size >= 0.1 ? 1 : 2)
}
