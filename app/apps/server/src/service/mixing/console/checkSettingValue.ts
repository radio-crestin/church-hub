import {
  type ParameterMetadata,
  type ParameterType,
  validateValue,
} from '@church-hub/mixer-osc'

import { consoleParameters } from './consoleParameters'
import { MixingInputError } from './mixingErrors'
import { mixValueAddress } from './mixValueAddress'
import type {
  ConsoleKind,
  MixSettingPath,
  MixSettingValue,
  MixTarget,
} from '../types'

const KINDS: ConsoleKind[] = ['x32', 'xair']

function addressOn(kind: ConsoleKind, target: MixTarget, path: MixSettingPath) {
  try {
    return mixValueAddress(kind, { target, param: path, value: 0 })
  } catch (error) {
    if (error instanceof MixingInputError) return null
    throw error
  }
}

/**
 * The setting as the first console kind that has it describes it, so a mix
 * can be saved before any console is connected. Throws MixingInputError when
 * no console has it.
 */
export function findSetting(
  target: MixTarget,
  path: MixSettingPath,
): ParameterMetadata {
  for (const kind of KINDS) {
    const address = addressOn(kind, target, path)
    const param = address ? consoleParameters(kind).get(address) : undefined
    if (param) return param
  }
  throw new MixingInputError(`${path} is not a setting of any mixer`)
}

type NumericType = Exclude<ParameterType, { kind: 'string' } | { kind: 'enum' }>

/** The lowest and highest value a number setting takes. */
function rangeOf(type: NumericType): [number, number] {
  switch (type.kind) {
    case 'level':
      return [type.minDb, type.maxDb]
    case 'bitmap':
      return [0, 2 ** type.bits - 1]
    default:
      return [Math.min(type.min, type.max), Math.max(type.min, type.max)]
  }
}

/** A choice by name, or by its position in the list. */
function checkChoice(value: MixSettingValue, values: string[]) {
  if (typeof value === 'string') return value
  if (Number.isInteger(value) && value >= 0 && value < values.length) {
    return value
  }
  throw new Error(`choice ${value} is not one of 0-${values.length - 1}`)
}

/**
 * The value as its kind takes it, before the console's own check: a number
 * setting takes only a finite number (no numeric text, NaN or Infinity),
 * held to its range; text only a text or choice setting.
 */
function typedValue(value: MixSettingValue, type: ParameterType) {
  if (type.kind === 'string') {
    if (typeof value !== 'string') throw new Error('needs text')
    return value
  }
  if (type.kind === 'enum') return checkChoice(value, type.values)
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('needs a finite number')
  }
  const [lo, hi] = rangeOf(type)
  return Math.min(hi, Math.max(lo, value))
}

/** A setting's value as the console's parameter table takes it (a choice's number becomes its name, a number is held to its range); throws MixingInputError for a value of the wrong kind. */
export function checkSettingValue(
  target: MixTarget,
  path: MixSettingPath,
  value: MixSettingValue,
): MixSettingValue {
  const param = findSetting(target, path)
  try {
    return validateValue(typedValue(value, param.type), param.type)
  } catch (error) {
    throw new MixingInputError(`${path}: ${(error as Error).message}`)
  }
}
