// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
// The simulated WING's bytes, written from the document's layouts apart from the driver's own reading of them.
import type { Leaf } from './wing-tree.js'

export type Arg = string | number | Buffer | { float: number }

const padded = (bytes: Buffer) =>
  Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)])
const zeroEnded = (text: string) => padded(Buffer.from(`${text}\0`, 'latin1'))

function int32(value: number): Buffer {
  const bytes = Buffer.alloc(4)
  bytes.writeInt32BE(value)
  return bytes
}
function float32(value: number): Buffer {
  const bytes = Buffer.alloc(4)
  bytes.writeFloatBE(value)
  return bytes
}

export function oscMessage(address: string, args: Arg[]): Buffer {
  let tags = ','
  const parts = args.map((arg) => {
    if (typeof arg === 'string') {
      tags += 's'
      return zeroEnded(arg)
    }
    if (typeof arg === 'number') {
      tags += 'i'
      return int32(arg)
    }
    if (Buffer.isBuffer(arg)) {
      tags += 'b'
      return Buffer.concat([int32(arg.length), padded(arg)])
    }
    tags += 'f'
    return float32(arg.float)
  })
  return Buffer.concat([zeroEnded(address), zeroEnded(tags), ...parts])
}

export function readOsc(
  packet: Buffer,
): { address: string; args: (string | number | Buffer)[] } | null {
  const text = (from: number) => {
    const end = packet.indexOf(0, from)
    const value = packet.toString('latin1', from, end < 0 ? undefined : end)
    return { value, next: from + Math.ceil((value.length + 1) / 4) * 4 }
  }
  const address = text(0)
  if (!address.value.startsWith('/')) return null
  if (address.next >= packet.length) return { address: address.value, args: [] }
  const tags = text(address.next)
  let at = tags.next
  const args: (string | number | Buffer)[] = []
  for (const tag of tags.value.slice(1)) {
    if (tag === 's') {
      const arg = text(at)
      args.push(arg.value)
      at = arg.next
    } else if (tag === 'b') {
      const size = packet.readInt32BE(at)
      args.push(packet.subarray(at + 4, at + 4 + size))
      at += 4 + Math.ceil(size / 4) * 4
    } else {
      args.push(tag === 'f' ? packet.readFloatBE(at) : packet.readInt32BE(at))
      at += 4
    }
  }
  return { address: address.value, args }
}

const UNITS = ['', 'dB', '%', 'ms', 'Hz', 'm', 's', 'oct']
const TYPES = [
  'node',
  'linear',
  'log',
  'fader',
  'integer',
  'words',
  'numbers',
  'text',
]

function word(value: number): Buffer {
  const bytes = Buffer.alloc(2)
  bytes.writeUInt16BE(value)
  return bytes
}
function long(value: number): Buffer {
  const bytes = Buffer.alloc(4)
  bytes.writeUInt32BE(value)
  return bytes
}
const short = (text: string) => {
  const bytes = Buffer.from(text, 'latin1')
  return Buffer.concat([Buffer.from([bytes.length]), bytes])
}

/** A number for a path, always the same (FNV-1a). */
export function hashOf(path: string): number {
  if (!path) return 0
  let hash = 0x811c9dc5
  for (const char of path)
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0
  return hash
}

/** A node definition response (0xdf), as the document's table 2 lays it out. */
export function definitionOf(
  parent: string,
  index: number,
  name: string,
  leaf: Leaf | null,
): Buffer {
  const path = parent ? `${parent}/${name}` : name
  const type = leaf ? TYPES.indexOf(leaf.kind) : 0
  const unit = leaf ? Math.max(0, UNITS.indexOf(leaf.unit)) : 0
  const flags = unit | (type << 4) | (leaf?.readonly ? 1 << 9 : 0)
  const more: Buffer[] = []
  if (leaf?.kind === 'linear' || leaf?.kind === 'log')
    more.push(float32(leaf.min), float32(leaf.max), int32(leaf.steps))
  if (leaf?.kind === 'integer') more.push(int32(leaf.min), int32(leaf.max))
  if (leaf?.kind === 'words')
    more.push(
      word(leaf.values.length),
      ...leaf.values.flatMap((v) => [short(v), short('')]),
    )
  if (leaf?.kind === 'numbers')
    more.push(
      word(leaf.values.length),
      ...leaf.values.flatMap((v) => [float32(Number(v) || 0), short('')]),
    )
  if (leaf?.kind === 'text') more.push(word(80))
  const body = Buffer.concat([
    long(hashOf(parent)),
    long(hashOf(path)),
    word(index),
    short(name),
    short((leaf?.longName ?? '').slice(0, 60)),
    word(flags),
    ...more,
  ])
  return Buffer.concat([Buffer.from([0xdf]), word(body.length), body])
}

/** A change on the WING's own connection: the parameter's number (0xd7), then its value by its type. */
export function changeOf(leaf: Leaf): Buffer {
  const { value } = leaf
  const data = (() => {
    if (leaf.kind === 'numbers')
      return Buffer.concat([Buffer.from([0xd5]), float32(Number(value))])
    if (typeof value === 'string') {
      const text = Buffer.from(value, 'latin1')
      if (text.length === 0) return Buffer.from([0xd0])
      return text.length <= 64
        ? Buffer.concat([Buffer.from([0x7f + text.length]), text])
        : Buffer.concat([Buffer.from([0xd1, text.length - 1]), text])
    }
    if (leaf.kind !== 'integer')
      return Buffer.concat([Buffer.from([0xd5]), float32(value)])
    return value >= 0 && value <= 63
      ? Buffer.from([value])
      : Buffer.concat([Buffer.from([0xd4]), int32(value)])
  })()
  return Buffer.concat([Buffer.from([0xd7]), long(hashOf(leaf.path)), data])
}

/** The document's transmit routine: `df`s in the data escaped, so none reads as a switch of channel. */
export function escaped(data: Buffer): Buffer {
  const out: number[] = []
  let esc = false
  for (let i = 0; i < data.length; i++) {
    let byte = data[i] as number
    if (byte === 0xdf) esc = true
    else {
      if (esc && byte >= 0xd0 && byte <= 0xd0 + 14) {
        byte = 0xde
        i--
      }
      esc = false
    }
    out.push(byte)
  }
  if (esc) out.push(0xde)
  return Buffer.from(out)
}
