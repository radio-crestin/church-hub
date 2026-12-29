// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import dgram from 'node:dgram'
import net from 'node:net'

import {
  type Arg,
  changeOf,
  definitionOf,
  escaped,
  oscMessage,
  readOsc,
} from './wing-bytes.js'
import { faderPosition, type Leaf, textOf, WingTree } from './wing-tree.js'

export interface WingEmulatorOptions {
  ip?: string
  /** Its OSC port (2223 on a real one); its own protocol answers on the port below. A free pair when left out. */
  port?: number
  name?: string
  /** `ngc-full`, `wing-compact` or `wing-rack`. */
  model?: string
  firmware?: string
  /** Refuses its own connection, as a WING with its remote lock on. */
  locked?: boolean
  /** Locked, it lets an app in and ends the connection only this many ms later (or at `dropConnections`), having told it nothing. */
  refusesAfter?: number
  /** It never says what its parameters are (`,b dd` stays unanswered). */
  nameless?: boolean
}

/**
 * A WING on the network, as Behringer's "WING Remote Protocols" V3.1.0 describes it (wing-tree: its parameters). It
 * answers `WING?`, OSC reads, writes, dumps (`,s *`) and descriptions (`,b dd`); keeps the one OSC subscription a WING
 * has, for the last that asked; and has the WING's own connection, which hears every change and asks for meters.
 * Like a real one it echoes nothing to the app that writes over OSC.
 */
export class WingEmulator {
  readonly tree = new WingTree()
  /** What apps wrote over OSC, oldest first. */
  readonly writes: { path: string; value: string | number }[] = []
  /** Every request over OSC, by its address. */
  readonly asked: string[] = []
  /** How many times it was asked who it is (`/?`), as Church Hub does every few seconds. */
  pings = 0
  /** How many times an app opened its own connection, let in or not. */
  accepted = 0
  /** Meter packets sent, by the number they were asked with. */
  readonly metersSent = new Map<number, number>()
  /** A channel's level in dBFS, by its number: the others rest at the noise floor. */
  readonly levels = new Map<number, number>()
  /** Told of each node read whole (`ch/1`): its contents, taken before, go out once this settles. */
  onRead: ((node: string) => void | Promise<void>) | null = null
  show = {
    name: '',
    scenes: [] as { name: string; values: [string, string | number][] }[],
  }
  private readonly osc = dgram.createSocket('udp4')
  private readonly finder = dgram.createSocket('udp4')
  private readonly server = net.createServer((socket) => this.accept(socket))
  private readonly clients = new Set<net.Socket>()
  /** Connections it forgot while its network was down: the app still thinks they are open. */
  private readonly forgotten = new Set<net.Socket>()
  /** Connections it is about to end (`refusesAfter`). */
  private readonly refusing = new Set<net.Socket>()
  private network: 'up' | 'down' | 'coming' = 'up'
  private subscriber: {
    ip: string
    port: number
    mode: string
    until: number
  } | null = null
  private readonly meterTimers = new Set<ReturnType<typeof setInterval>>()

  constructor(private readonly options: WingEmulatorOptions = {}) {}

  get port(): number {
    return this.osc.address().port
  }
  get ip(): string {
    return this.options.ip ?? '127.0.0.1'
  }
  /** How many apps are on its own connection now. */
  get connections(): number {
    return this.clients.size
  }
  get hasSubscriber(): boolean {
    return (this.subscriber?.until ?? 0) > Date.now()
  }

  async open(): Promise<this> {
    this.osc.on('message', (packet, from) => this.onOsc(packet, from))
    this.finder.on('message', (packet, from) => {
      if (packet.toString('latin1').startsWith('WING?'))
        this.finder.send(this.identity(), from.port, from.address)
    })
    for (let tries = 0; ; tries++) {
      const port =
        this.options.port ?? 20_000 + Math.floor(Math.random() * 20_000) * 2 + 1
      // A socket that failed to bind may not bind again: a port is tried first.
      if (!this.options.port && tries < 20 && !(await this.isFree(port)))
        continue
      await this.bind(port)
      return this
    }
  }

  /** Whether nothing holds the pair, which is let go again. */
  private async isFree(port: number): Promise<boolean> {
    const server = net.createServer()
    const sockets = [port, port - 1].map((at) => ({
      at,
      socket: dgram.createSocket('udp4'),
    }))
    const bound = await Promise.allSettled([
      new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(port - 1, this.ip, () => resolve())
      }),
      ...sockets.map(
        ({ at, socket }) =>
          new Promise<void>((resolve, reject) => {
            socket.once('error', reject)
            socket.bind(at, this.ip, () => resolve())
          }),
      ),
    ])
    await Promise.all([
      new Promise((resolve) => server.close(resolve)),
      ...sockets.map(
        ({ socket }, i) =>
          bound[i + 1]?.status !== 'fulfilled' ||
          new Promise<void>((resolve) => socket.close(() => resolve())),
      ),
    ])
    return bound.every(({ status }) => status === 'fulfilled')
  }

  private async bind(port: number): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject)
      this.server.listen(port - 1, this.ip, () => resolve())
    })
    for (const [socket, at] of [
      [this.osc, port],
      [this.finder, port - 1],
    ] as const) {
      await new Promise<void>((resolve, reject) => {
        socket.once('error', reject)
        socket.bind(at, this.ip, () => resolve())
      })
    }
  }

  async close(): Promise<void> {
    for (const timer of this.meterTimers) clearInterval(timer)
    this.dropConnections()
    for (const client of this.forgotten) client.destroy()
    this.osc.close()
    this.finder.close()
    await new Promise((resolve) => this.server.close(resolve))
  }

  /** A parameter's value now, by the WING's path (`ch/1/fdr`). */
  value(path: string): string | number {
    return this.leaf(path).value
  }

  /** Someone moves a control on the desk. */
  move(path: string, value: string | number): void {
    this.set(path, value)
  }

  /** Ends its own connections, as a WING that restarts its network does. */
  dropConnections(): void {
    for (const client of [...this.clients, ...this.refusing]) client.destroy()
  }

  /** Its network goes down: it hears and says nothing, and no app is told that its connection is gone. */
  leave(): void {
    this.network = 'down'
    this.subscriber = null
    for (const client of this.clients) this.forgotten.add(client)
    this.clients.clear()
  }

  /** Its network is up again: now, or as an app next asks who it is, so that nothing sent before that reached it. */
  comeBack(when: 'now' | 'asked' = 'asked'): void {
    this.network = when === 'now' ? 'up' : 'coming'
  }

  private leaf(path: string): Leaf {
    const leaf = this.tree.leaves.get(path)
    if (!leaf) throw new Error(`The WING has no ${path}`)
    return leaf
  }

  private identity(): string {
    const {
      name = 'Church WING',
      model = 'ngc-full',
      firmware = '3.1.0',
    } = this.options
    return `WING,${this.ip},${name},${model},S230600000,${firmware}`
  }

  // --- OSC ---

  private onOsc(packet: Buffer, from: dgram.RemoteInfo): void {
    const message = readOsc(packet)
    if (!message) return
    const { address, args } = message
    if (this.network === 'coming' && address === '/?') this.network = 'up'
    if (this.network !== 'up') return
    const reply = (to: string, values: Arg[]) =>
      this.osc.send(oscMessage(to, values), from.port, from.address)
    if (address === '/?') {
      this.pings++
      return reply('/?', [this.identity()])
    }
    if (/^\/\*[bsS]$/.test(address)) {
      this.subscriber = {
        ip: from.address,
        port: from.port,
        mode: address.slice(2),
        until: Date.now() + 10_000,
      }
      return
    }
    this.asked.push(address)
    const path = address.slice(1)
    const leaf = this.tree.leaves.get(path)
    const [arg] = args
    if (Buffer.isBuffer(arg)) {
      if (arg.at(-1) !== 0xdd || this.options.nameless) return
      const answer = this.describe(path, leaf)
      return reply(address, [answer.length > 1 ? answer : 'NODE NOT FOUND'])
    }
    if (leaf) {
      if (arg === undefined) return reply(address, valueArgs(leaf))
      if (leaf.readonly) return
      this.writes.push({ path, value: arg })
      if (!this.set(path, arg)) reply('/*', ['VALUE ERROR'])
      return
    }
    const below = this.tree.below(path)
    if (below.length === 0) return reply('/*', ['NODE NOT FOUND'])
    if (arg === '*') {
      const contents = this.dump(path)
      if (!this.onRead) return reply(address, [contents])
      void Promise.resolve(this.onRead(path)).then(() =>
        reply(address, [contents]),
      )
      return
    }
    if (arg === undefined)
      reply(
        address,
        below.map(({ name }) => name),
      )
  }

  private describe(path: string, leaf: Leaf | undefined): Buffer {
    const parent = path.slice(0, Math.max(0, path.lastIndexOf('/')))
    const definitions = leaf
      ? [definitionOf(parent, 0, leaf.name, leaf)]
      : this.tree
          .below(path)
          .map(({ name, leaf: child }, i) => definitionOf(path, i, name, child))
    return Buffer.concat([...definitions, Buffer.from([0xde])])
  }

  /** A node as one line, the way the document prints /ch/1: in its order, status left out, a dot for each step up. */
  private dump(root: string): string {
    let line = ''
    let at: string[] = []
    const walk = (node: string, steps: string[]) => {
      for (const { name, leaf } of this.tree.below(node)) {
        if (name.startsWith('$')) continue
        if (!leaf) {
          walk(`${node}/${name}`, [...steps, name])
          continue
        }
        let shared = 0
        while (shared < at.length && at[shared] === steps[shared]) shared++
        const up = '.'.repeat(at.length - shared)
        line += `${up}${[...steps.slice(shared), name].join('.')}=${quoted(textOf(leaf))},`
        at = steps
      }
    }
    walk(root, [])
    return line
  }

  // --- Changes ---

  private set(path: string, value: string | number): boolean {
    const leaf = this.leaf(path)
    if (path === '$ctl/lib/$action') return this.act(String(value))
    if (!this.tree.put(leaf, value)) return false
    this.tell(leaf)
    // The fader and mute as the DCAs and mute groups leave them move along.
    const shadow = this.tree.leaves.get(path.replace(/\/(fdr|mute)$/, '/$$$1'))
    if (shadow && shadow !== leaf) {
      shadow.value = leaf.value
      this.tell(shadow)
    }
    return true
  }

  /** Show control: GO loads the scene `$actionidx` points to. */
  private act(action: string): boolean {
    if (action !== 'GO') return false
    const index = Number(this.value('$ctl/lib/$actionidx'))
    const scene = this.show.scenes[index - 1]
    if (!scene) return false
    this.leaf('$ctl/lib/$actidx').value = index
    for (const [path, value] of scene.values) this.set(path, value)
    return true
  }

  openShow(show: WingEmulator['show']): void {
    this.show = show
    this.leaf('$ctl/lib/$actshow').value = show.name
    Object.assign(this.leaf('$ctl/lib/$scenes'), {
      kind: 'words',
      values: show.scenes.map(({ name }) => name),
    })
  }

  private tell(leaf: Leaf): void {
    const change = escaped(changeOf(leaf))
    for (const client of this.clients)
      client.write(Buffer.concat([Buffer.from([0xdf, 0xd1]), change]))
    if (!this.subscriber || !this.hasSubscriber) return
    const { ip, port, mode } = this.subscriber
    const args = mode === 'S' ? valueArgs(leaf).slice(-1) : valueArgs(leaf)
    this.osc.send(oscMessage(`/${leaf.path}`, args), port, ip)
  }

  // --- Its own connection ---

  private accept(socket: net.Socket): void {
    this.accepted++
    const { locked, refusesAfter } = this.options
    if (locked && refusesAfter && this.network === 'up') {
      this.refusing.add(socket)
      socket.on('error', () => socket.destroy())
      setTimeout(() => socket.destroy(), refusesAfter)
      return
    }
    if (locked || this.network !== 'up') {
      socket.destroy()
      return
    }
    this.clients.add(socket)
    socket.setTimeout(10_000, () => socket.destroy())
    socket.on('error', () => socket.destroy())
    let channel = -1
    let esc = false
    let request: number[] = []
    let meterPort = 0
    let report = 0
    const meters = new Map<
      number,
      { kinds: [number, number][]; until: number }
    >()
    const timer = setInterval(() => {
      for (const [id, { kinds, until }] of meters) {
        if (until < Date.now()) meters.delete(id)
        else if (meterPort)
          this.osc.send(
            this.meterPacket(id, kinds),
            meterPort,
            socket.remoteAddress?.replace('::ffff:', '') ?? this.ip,
          )
      }
    }, 50)
    this.meterTimers.add(timer)
    socket.on('close', () => {
      this.clients.delete(socket)
      clearInterval(timer)
      this.meterTimers.delete(timer)
    })
    const lasting = () => Date.now() + 5000
    /** `d3` the port to send to, `d4` a report's number (again: 5 s more), `dc` … `de` what it holds. */
    const onMeterByte = (byte: number) => {
      request.push(byte)
      const [token] = request
      const bytes = Buffer.from(request)
      if (token === 0xd3 && bytes.length === 3)
        meterPort = bytes.readUInt16BE(1)
      else if (token === 0xd4 && bytes.length === 5) {
        report = bytes.readUInt32BE(1)
        const held = meters.get(report)
        if (held) held.until = lasting()
      } else if (token === 0xdc && byte === 0xde)
        meters.set(report, {
          kinds: kindsOf(request.slice(1, -1)),
          until: lasting(),
        })
      else if (token === 0xd3 || token === 0xd4 || token === 0xdc) return
      request = []
    }
    socket.on('data', (bytes) => {
      for (const byte of bytes) {
        if (byte === 0xdf && !esc) {
          esc = true
          continue
        }
        if (esc && byte !== 0xdf) {
          esc = false
          if (byte >= 0xd0 && byte < 0xde) {
            channel = byte - 0xd0
            continue
          }
          if (channel === 3) onMeterByte(0xdf)
          if (byte === 0xde) continue
        }
        if (channel === 3) onMeterByte(byte)
      }
    })
  }

  private meterPacket(id: number, kinds: [number, number][]): Buffer {
    this.metersSent.set(id, (this.metersSent.get(id) ?? 0) + 1)
    const words = kinds.flatMap(([kind, n]) => this.meterWords(kind, n))
    const packet = Buffer.alloc(4 + words.length * 2)
    packet.writeUInt32BE(id)
    words.forEach((word, i) => packet.writeInt16BE(word, 4 + i * 2))
    return packet
  }

  /** What each kind of meter holds, by the document's table 5; levels in 1/256 dB. */
  private meterWords(kind: number, n: number): number[] {
    const db = (level: number) => Math.round(Math.max(-127, level) * 256)
    if (kind === 0xaa)
      return Array.from({ length: 120 }, (_, i) =>
        db(-60 - Math.abs(i - 60) / 4),
      )
    if (kind === 0xa5) return [db(-20), db(-20), db(-20 - n), db(-20 - n)]
    if (kind === 0xa6)
      return [db(-30), db(-30), db(-33), db(-33), 0, 0, 0, 0, 0, 0]
    const input = kind === 0xa0 ? (this.levels.get(n) ?? -100) : -100
    const mix =
      kind === 0xa3 && n === 1 ? Math.max(-100, ...this.levels.values()) : input
    const fader = Number(
      this.tree.leaves.get(kind === 0xa0 ? `ch/${n}/fdr` : 'main/1/fdr')
        ?.value ?? 0,
    )
    // Gate and compressor gain: a quarter of what each can take away.
    return [
      db(mix),
      db(mix - 1),
      db(mix + fader),
      db(mix + fader - 2),
      db(mix),
      0,
      db(mix),
      n === 1 ? 64 : 0,
    ]
  }
}

function valueArgs(leaf: Leaf): Arg[] {
  const { value, kind, min, max } = leaf
  if (typeof value === 'string')
    return kind === 'numbers'
      ? [
          value,
          {
            float:
              leaf.values.indexOf(value) / Math.max(1, leaf.values.length - 1),
          },
          { float: Number(value) },
        ]
      : [value]
  const raw =
    kind === 'fader'
      ? faderPosition(value)
      : kind === 'log'
        ? Math.log(value / min) / Math.log(max / min)
        : (value - min) / (max - min || 1)
  return [
    textOf(leaf),
    { float: raw },
    kind === 'integer' ? value : { float: value },
  ]
}

const quoted = (text: string) => (/[\s,:=]/.test(text) ? `'${text}'` : text)

/** A collection's kinds, each with the numbers after it; the analyser has none. */
function kindsOf(bytes: number[]): [number, number][] {
  const kinds: [number, number][] = []
  let kind = 0
  for (const byte of bytes) {
    if (byte < 0xa0) kinds.push([kind, byte + 1])
    else {
      kind = byte
      if (kind === 0xaa) kinds.push([kind, 1])
    }
  }
  return kinds
}

export const startWingEmulator = (
  options?: WingEmulatorOptions,
): Promise<WingEmulator> => new WingEmulator(options).open()
