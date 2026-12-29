// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.

/** What the WING says of one of its nodes or parameters. */
export interface WingDefinition {
  /** The node it is in and its own number: how the WING names both in its changes. */
  parent: number
  hash: number
  name: string
  /** Its name in words ("CONNECTION"), or empty. */
  longName: string
  kind:
    | 'node'
    | 'linear'
    | 'log'
    | 'fader'
    | 'integer'
    | 'words'
    | 'numbers'
    | 'text'
  unit: string
  readonly: boolean
  min?: number
  max?: number
  steps?: number
  /** A list's choices, by index. */
  values?: string[]
}

const DEFINITION = 0xdf
const UNITS = ['', 'dB', '%', 'ms', 'Hz', 'm', 's', 'oct']
const KINDS = [
  'node',
  'linear',
  'log',
  'fader',
  'integer',
  'words',
  'numbers',
  'text',
] as const
const READ_ONLY = 1 << 9

class Reader {
  at = 0
  constructor(private readonly bytes: Buffer) {}

  get left(): number {
    return this.bytes.length - this.at
  }
  byte(): number {
    return this.bytes.readUInt8(this.at++)
  }
  word(): number {
    this.at += 2
    return this.bytes.readUInt16BE(this.at - 2)
  }
  long(): number {
    this.at += 4
    return this.bytes.readUInt32BE(this.at - 4)
  }
  signed(): number {
    this.at += 4
    return this.bytes.readInt32BE(this.at - 4)
  }
  float(): number {
    this.at += 4
    return this.bytes.readFloatBE(this.at - 4)
  }
  text(): string {
    const length = this.byte()
    this.at += length
    return this.bytes.toString('latin1', this.at - length, this.at)
  }
}

/** A scale's end or a list's number as people write it: 0.44, not the nearest 32-bit float. */
const written = (value: number) => Number(value.toPrecision(6))

function list<T>(count: number, read: () => T): T[] {
  return Array.from({ length: count }, read)
}

function definitionOf(r: Reader): WingDefinition {
  const parent = r.long()
  const hash = r.long()
  r.word() // its place among its node's
  const name = r.text()
  const longName = r.text()
  const flags = r.word()
  const kind = KINDS[(flags >> 4) & 0xf] ?? 'node'
  const definition: WingDefinition = {
    parent,
    hash,
    name,
    longName,
    kind,
    unit: UNITS[flags & 0xf] ?? '',
    readonly: (flags & READ_ONLY) !== 0,
  }
  switch (kind) {
    case 'linear':
    case 'log':
      return {
        ...definition,
        min: written(r.float()),
        max: written(r.float()),
        steps: r.signed(),
      }
    case 'integer':
      return { ...definition, min: r.signed(), max: r.signed() }
    case 'words':
      return {
        ...definition,
        values: list(r.word(), () => {
          const word = r.text()
          r.text() // the word spelled out
          return word
        }),
      }
    case 'numbers':
      return {
        ...definition,
        values: list(r.word(), () => {
          const value = String(written(r.float()))
          r.text()
          return value
        }),
      }
    default:
      return definition
  }
}

/** The definitions in the WING's answer to a request for them (0xdd): one for a parameter, one per child for a node. */
export function parseWingDefinitions(bytes: Buffer): WingDefinition[] {
  const definitions: WingDefinition[] = []
  const reader = new Reader(bytes)
  while (reader.left > 2 && reader.byte() === DEFINITION) {
    const length = reader.word() || reader.long()
    const end = reader.at + length
    if (end > bytes.length) break
    definitions.push(definitionOf(new Reader(bytes.subarray(reader.at, end))))
    reader.at = end
  }
  return definitions
}
