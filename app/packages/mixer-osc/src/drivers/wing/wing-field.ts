// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.

import { onWingStep, parseWingNumber, wingLevel } from './wing-values.js'
import type {
  ParameterMetadata,
  ParameterType,
} from '../../device/device-driver.js'

/** A block that loads one of several models, and the one whose parameters have names of their own here. */
export type WingBlock = 'gate' | 'dyn' | 'eq' | 'tool' | 'fx'
export const NAMED_MODEL: Record<WingBlock, string> = {
  gate: 'GATE',
  dyn: 'COMP',
  eq: 'STD',
  tool: 'TILT',
  fx: '',
}

/**
 * One parameter in Church Hub's names (`/ch/01/eq/2/g`, as an X32 or an X Air has it) and in the WING's
 * (`ch/1/eq/1g`), with what turns a value of one into the other's.
 */
export interface WingField extends Codec {
  /** Its type starts as the document has it and becomes what the connected WING says (refineWingField). */
  meta: ParameterMetadata
  /** The WING's path, without its leading slash. */
  path: string
  /** Its type is what the connected WING said: only then is a number brought onto its scale. */
  isScaled?: boolean
  /** It exists only while the block holds its named model. */
  block?: WingBlock
}

export interface Codec {
  /** `held`: what the parameter has now, for one that shares its path with others (a strip's tags). */
  toWing(
    value: string | number,
    type: ParameterType,
    held?: string,
  ): string | number
  /** From a text ("-oo", "10k02", "PEQ") or a number (-3, 1; a list's choice by its index). */
  fromWing(
    raw: string | number,
    type: ParameterType,
    isScaled?: boolean,
  ): string | number
  /** The WING's words Church Hub has another one for (`SHV` → `LShv`). */
  names?: Record<string, string>
}

/** Off and on, 0 and 1; `inverted` for the WING's mute, which is Church Hub's switch the other way round. */
export const switchCodec = (inverted = false): Codec => ({
  toWing: (value) => ((value === 'ON' || value === 1) === inverted ? 0 : 1),
  fromWing: (raw) => ((Number(raw) !== 0) === inverted ? 'OFF' : 'ON'),
})

/** A word of the WING's own list; `names` are Church Hub's words for some of them. */
export function wordCodec(names: Record<string, string> = {}): Codec {
  const wing = new Map(Object.entries(names).map(([w, own]) => [own, w]))
  const wordsOf = (type: ParameterType) =>
    type.kind === 'enum' ? type.values : []
  return {
    names,
    toWing: (value, type) => {
      const word =
        typeof value === 'number' ? (wordsOf(type)[value] ?? '') : value
      return wing.get(word) ?? word
    },
    fromWing: (raw, type) => {
      const words = wordsOf(type)
      if (typeof raw === 'number') return words[raw] ?? String(raw)
      const own = names[raw] ?? raw
      return (
        words.find((word) => word.toLowerCase() === own.toLowerCase()) ??
        // A ratio comes as its number: 3 is "3.0".
        words.find((word) => own !== '' && Number(word) === Number(own)) ??
        own
      )
    },
  }
}

/** A word the WING keeps as its number, from 1 (a colour). */
export const numberedCodec = (words: readonly string[]): Codec => ({
  toWing: (value) =>
    typeof value === 'number' ? value + 1 : words.indexOf(value) + 1,
  fromWing: (raw) => words[Number(raw) - 1] ?? (words[0] as string),
})

/** A number on the parameter's scale; a level's bottom is the WING's -∞. */
export const numberCodec: Codec = {
  toWing: (value, type) => {
    const number = onWingStep(Number(value), type)
    return type.kind === 'level' ? wingLevel(number) : number
  },
  fromWing: (raw, type, isScaled) => {
    const number = typeof raw === 'number' ? raw : parseWingNumber(raw)
    // The document gives some scales twice, not alike: a number brought onto the wrong one would read as another later.
    return isScaled || type.kind === 'level' || type.kind === 'int'
      ? onWingStep(number, type)
      : Number(number.toPrecision(4))
  },
}

/** What the WING says of a parameter, in Church Hub's words and units. */
export const readWingField = (field: WingField, raw: string | number) =>
  field.fromWing(raw, field.meta.type, field.isScaled)

export const textCodec: Codec = {
  toWing: (value) => String(value),
  fromWing: (raw) => String(raw),
}

const tagsOf = (text: string) =>
  text
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)

/**
 * The groups a strip is in, which the WING keeps among its tags: `#D3` is DCA 3, `#M1` mute group 1. As a bitmap here,
 * group 1 the lowest bit. A write keeps every other tag.
 */
export const groupTagCodec = (letter: 'D' | 'M', groups: number): Codec => {
  const own = new RegExp(`^#${letter}(\\d+)$`)
  return {
    toWing: (value, _type, held = '') => {
      const others = tagsOf(held).filter((tag) => !own.test(tag))
      const mine = Array.from({ length: groups }, (_, i) => i).filter(
        (i) => Number(value) & (1 << i),
      )
      return [...others, ...mine.map((i) => `#${letter}${i + 1}`)].join(',')
    },
    fromWing: (raw) =>
      tagsOf(String(raw)).reduce((bits, tag) => {
        const group = Number(own.exec(tag)?.[1] ?? 0)
        return group >= 1 && group <= groups ? bits | (1 << (group - 1)) : bits
      }, 0),
  }
}
