// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
// What each effect, gate, compressor, EQ and tone filter a WING can load is made of, as the WING itself says once one is
// loaded: its parameters by number (`/fx/3/par/02`, `/ch/01/dyn/par/05`), with their names, units and ranges.

import type { WingDefinition } from './wing-definitions.js'
import { NAMED_MODEL, type WingBlock } from './wing-field.js'
import { unquote } from '../../scene/scn-format.js'
import type { FxParamDef } from '../xair/xair-fx.js'

export interface WingModelParam extends FxParamDef {
  /** Its name on the WING: `/fx/3/<key>`. */
  key: string
}

/** In every block of its kind, whatever it holds: its switch, its model and the solo keys. */
const NOT_THE_MODELS = new Set(['on', 'mdl', 'fxmix'])
/** The tone filter shares its node with the cuts. */
const CUTS = new Set(['lc', 'lcf', 'lcs', 'hc', 'hcf', 'hcs', 'tf'])

const learned = new Map<string, WingModelParam[]>()

/** "PRE DELAY" as the screens write a name: "Pre delay". */
function readable(name: string): string {
  const text = name.trim()
  if (text !== text.toUpperCase()) return text
  return text.charAt(0) + text.slice(1).toLowerCase()
}

function toParam(definition: WingDefinition, index: number): WingModelParam {
  const { name, longName, kind, unit, values } = definition
  const isSwitch =
    kind === 'integer' && definition.min === 0 && definition.max === 1
  const choices = values ?? (isSwitch ? ['OFF', 'ON'] : undefined)
  const min = definition.min ?? (kind === 'fader' ? -90 : 0)
  const max = definition.max ?? (kind === 'fader' ? 10 : 1)
  return {
    key: name,
    index,
    name: readable(longName || name),
    min,
    max,
    steps: definition.steps ?? (kind === 'fader' ? 1001 : max - min + 1),
    log: kind === 'log',
    unit: kind === 'fader' ? 'dB' : unit,
    choice: choices !== undefined,
    ...(choices && { choices }),
  }
}

/** Keeps what the WING says of the model a block holds. */
export function learnWingModel(
  block: WingBlock,
  model: string,
  definitions: WingDefinition[],
): void {
  const own = definitions.filter(
    ({ name, kind }) =>
      kind !== 'node' &&
      kind !== 'text' &&
      !name.startsWith('$') &&
      !NOT_THE_MODELS.has(name) &&
      !(block === 'tool' && CUTS.has(name)),
  )
  learned.set(
    `${block}:${model}`,
    own.map((definition, i) => toParam(definition, i + 1)),
  )
}

export const knowsWingModel = (block: WingBlock, model: string): boolean =>
  model === 'NONE' || learned.has(`${block}:${model}`)

/**
 * The parameters of a block's model by number, in the WING's order; none for the model whose parameters have names of
 * their own (`gate/thr`), nor for one no WING has shown yet.
 */
export function wingModelParams(
  block: WingBlock,
  model: string,
): WingModelParam[] {
  return model === NAMED_MODEL[block]
    ? []
    : (learned.get(`${block}:${model}`) ?? [])
}

/** A numbered parameter's value in a scene line: a number as it is, a choice as its word in quotes ("8" is one of a ratio's). */
export const wingModelToken = (
  param: WingModelParam,
  value: string | number,
): string =>
  param.choice
    ? `"${typeof value === 'number' ? (param.choices?.[value] ?? value) : value}"`
    : String(value)

/** What a scene line's token of a numbered parameter says: a choice's word, or a number. */
export const fromWingModelToken = (token: string): string | number =>
  token.startsWith('"') ? unquote(token) : Number(token)

/** Whether the address says which model a block holds (`/ch/01/dyn/mode`, `/fx/3/type`). */
export const isWingModelAddress = (address: string): boolean =>
  /^\/fx\/\d+\/type$|\/(gate|dyn|eq|tool)\/mode$/.test(address)

const PAR = /^(.*\/)par\/(\d\d)$/
const BLOCK_OF = /\/(gate|dyn|eq|tool)\/$/

/** The block a numbered parameter is in: its kind, the address that says which model it holds, and the number. */
export function wingModelParamAt(
  address: string,
): { block: WingBlock; typeAddress: string; index: number } | null {
  const [, node, index] = PAR.exec(address) ?? []
  if (!node || !index) return null
  const strip = BLOCK_OF.exec(node)?.[1] as WingBlock | undefined
  return {
    block: strip ?? 'fx',
    typeAddress: `${node}${strip ? 'mode' : 'type'}`,
    index: Number(index),
  }
}
