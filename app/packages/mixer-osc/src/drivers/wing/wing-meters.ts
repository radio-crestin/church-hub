// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import dgram from 'node:dgram'

import { pad2, WING_COUNTS } from './wing-constants.js'
import { METER_CHANNEL, type WingNativeConnection } from './wing-native.js'
import type { MeterBankData, MeterSample } from '../../device/meter-state.js'
import { logger } from '../../logger.js'

/** The three sets of meters asked for, each by the number its packets carry. */
export const WING_METERS = {
  levels: 1,
  console: 2,
  rta: 3,
} as const
export type WingMeterSet = keyof typeof WING_METERS

/** The names their banks have here, as an X32's and an X Air's are their `/meters/N`. */
export const wingMeterAddress = (set: WingMeterSet): string => `/meters/${set}`

/** A meter collection's kinds, by their token. */
const KIND = {
  channel: 0xa0,
  aux: 0xa1,
  bus: 0xa2,
  main: 0xa3,
  matrix: 0xa4,
  dca: 0xa5,
  fx: 0xa6,
  rta: 0xaa,
}

interface Group {
  kind: keyof typeof KIND
  count: number
  words: number
  read(words: number[], n: number): MeterBankData['channels']
}

/** Levels come in 1/256 dB. */
const sample = (db: number): MeterSample => ({
  db: Math.max(-120, db),
  linear: db <= -120 ? 0 : 10 ** (db / 20),
})
const level = (word = -120 * 256) => sample(word / 256)

/** A gain reduction comes as a part of what the model can take away: 60 dB for the WING's own gate, 20 for the others. */
const reduction = (word = 0, full: number) =>
  sample(-(Math.abs(word) / 256) * full)

const loudest = (a = -120 * 256, b = -120 * 256) => level(Math.max(a, b))

/** An input's eight: in L and R, out L and R, gate key and gain, compressor key and gain. Shown before its fader. */
const input =
  (own: string, hasGate: boolean) =>
  (w: number[], n: number): MeterBankData['channels'] => [
    {
      label: `${own}/${pad2(n)}`,
      category: 'input',
      sample: loudest(w[0], w[1]),
    },
    ...(hasGate
      ? [
          {
            label: `gate/${own}/${pad2(n)}`,
            category: 'gate',
            sample: reduction(w[5], 60),
          },
        ]
      : []),
    {
      label: `comp/${own}/${pad2(n)}`,
      category: 'compressor',
      sample: reduction(w[7], 20),
    },
  ]

/** A mix's eight, shown after its fader, left and right apart. */
const mix =
  (id: (n: number) => string, category: string) =>
  (w: number[], n: number): MeterBankData['channels'] => [
    { label: `${id(n)}/L`, category, sample: level(w[2]) },
    { label: `${id(n)}/R`, category, sample: level(w[3]) },
    {
      label: `comp/${id(n)}`,
      category: 'compressor',
      sample: reduction(w[7], 20),
    },
  ]

const GROUPS: Record<'levels' | 'console', Group[]> = {
  levels: [
    {
      kind: 'channel',
      count: WING_COUNTS.channel,
      words: 8,
      read: input('ch', true),
    },
    {
      kind: 'aux',
      count: WING_COUNTS.auxin,
      words: 8,
      read: input('auxin', false),
    },
    {
      kind: 'bus',
      count: WING_COUNTS.bus,
      words: 8,
      read: mix((n) => `bus/${pad2(n)}`, 'bus'),
    },
    {
      kind: 'main',
      count: WING_COUNTS.main,
      words: 8,
      read: mix((n) => `main/${n}`, 'main'),
    },
    {
      kind: 'matrix',
      count: WING_COUNTS.matrix,
      words: 8,
      read: mix((n) => `mtx/${pad2(n)}`, 'matrix'),
    },
  ],
  console: [
    {
      kind: 'dca',
      count: WING_COUNTS.dca,
      words: 4,
      read: (w, n) => [
        {
          label: `dca/${n}`,
          category: 'console_dca',
          sample: loudest(w[2], w[3]),
        },
      ],
    },
    {
      kind: 'fx',
      count: WING_COUNTS.fx,
      words: 10,
      read: (w, n) => [
        {
          label: `fx/${n}/in/L`,
          category: 'console_fx',
          sample: level(w[0]),
        },
        {
          label: `fx/${n}/in/R`,
          category: 'console_fx',
          sample: level(w[1]),
        },
        {
          label: `fx/${n}/out/L`,
          category: 'console_fx',
          sample: level(w[2]),
        },
        {
          label: `fx/${n}/out/R`,
          category: 'console_fx',
          sample: level(w[3]),
        },
      ],
    },
  ],
}

/** The request for a set: its number, then the kinds and which of each. */
function collectionOf(set: WingMeterSet): Buffer {
  const wanted =
    set === 'rta'
      ? [KIND.rta]
      : GROUPS[set].flatMap(({ kind, count }) => [
          KIND[kind],
          ...Array.from({ length: count }, (_, i) => i),
        ])
  return Buffer.from([0xdc, ...wanted, 0xde])
}

const reportId = (set: WingMeterSet) => {
  const id = Buffer.from([0xd4, 0, 0, 0, 0])
  id.writeUInt32BE(WING_METERS[set], 1)
  return id
}

export interface WingMeterEvents {
  onBank(address: string, bank: MeterBankData): void
  /** The analyser's bands in dB. */
  onRta(bands: number[]): void
}

/** Decodes a packet of meters: the set's number, then its readings in the order they were asked for. */
export function readMeterPacket(packet: Buffer, events: WingMeterEvents): void {
  if (packet.length < 6) return
  const id = packet.readUInt32BE(0)
  const words: number[] = []
  for (let at = 4; at + 1 < packet.length; at += 2)
    words.push(packet.readInt16BE(at))
  if (id === WING_METERS.rta) {
    events.onRta(words.map((word) => Math.max(-120, word / 256)))
    return
  }
  const set = (['levels', 'console'] as const).find(
    (name) => WING_METERS[name] === id,
  )
  if (!set) return
  const channels: MeterBankData['channels'] = []
  let at = 0
  for (const group of GROUPS[set]) {
    for (let n = 1; n <= group.count && at + group.words <= words.length; n++) {
      channels.push(...group.read(words.slice(at, at + group.words), n))
      at += group.words
    }
  }
  events.onBank(wingMeterAddress(set), { name: set, channels })
}

/** A request for meters lasts 5 s. */
const RENEW_MS = 2000

/** The meters being watched, asked for over the WING's connection and sent by it to a UDP port of ours. */
export class WingMeters {
  private readonly socket = dgram.createSocket('udp4')
  private readonly watched = new Set<WingMeterSet>()
  private renewals: ReturnType<typeof setInterval> | null = null
  private connection: WingNativeConnection | null = null
  private port = 0

  constructor(events: WingMeterEvents) {
    this.socket.on('message', (packet) => readMeterPacket(packet, events))
    this.socket.on('error', (error) =>
      logger.warn('WING meters socket error', { error: error.message }),
    )
  }

  async open(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.socket.once('error', reject)
      this.socket.bind(0, () => {
        this.socket.off('error', reject)
        resolve()
      })
    })
    this.port = this.socket.address().port
  }

  /** The connection to ask over, now or again; null while there is none. */
  use(connection: WingNativeConnection | null): void {
    this.connection = connection
    if (!connection) return
    const port = Buffer.from([0xd3, 0, 0])
    port.writeUInt16BE(this.port, 1)
    connection.send(METER_CHANNEL, port)
    for (const set of this.watched) this.ask(set)
  }

  watches(set: WingMeterSet): boolean {
    return this.watched.has(set)
  }

  start(set: WingMeterSet): void {
    this.watched.add(set)
    this.ask(set)
    this.renewals ??= setInterval(() => this.renew(), RENEW_MS)
  }

  /** Not asked for again, a set ends by itself within 5 s. */
  stop(set: WingMeterSet): void {
    this.watched.delete(set)
    if (this.watched.size > 0 || !this.renewals) return
    clearInterval(this.renewals)
    this.renewals = null
  }

  close(): void {
    if (this.renewals) clearInterval(this.renewals)
    this.renewals = null
    this.watched.clear()
    this.connection = null
    this.socket.close()
  }

  private ask(set: WingMeterSet): void {
    this.connection?.send(
      METER_CHANNEL,
      Buffer.concat([reportId(set), collectionOf(set)]),
    )
  }

  private renew(): void {
    for (const set of this.watched)
      this.connection?.send(METER_CHANNEL, reportId(set))
  }
}
