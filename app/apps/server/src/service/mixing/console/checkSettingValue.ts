import { type ParameterMetadata, validateValue } from '@church-hub/mixer-osc'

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

/** A setting's value as the console's parameter table takes it (a choice's number becomes its name); throws MixingInputError when out of range. */
export function checkSettingValue(
  target: MixTarget,
  path: MixSettingPath,
  value: MixSettingValue,
): MixSettingValue {
  const param = findSetting(target, path)
  try {
    return validateValue(value, param.type)
  } catch (error) {
    throw new MixingInputError(`${path}: ${(error as Error).message}`)
  }
}
