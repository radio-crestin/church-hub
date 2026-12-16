import { checkSettingValue, findSetting } from './console/checkSettingValue'
import { MixingInputError } from './console/mixingErrors'
import { MAX_DB, MIN_DB } from './console/mixValueAddress'
import { isStripAddress } from './console/settingOfAddress'
import type { MixSettingPath, MixTarget, MixValue } from './types'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

function parseTarget(raw: unknown): MixTarget {
  if (!isObject(raw)) throw new MixingInputError('A change needs a target')
  const { kind } = raw
  if (kind === 'main' || kind === 'console') return { kind }
  if (kind === 'channel' || kind === 'bus') {
    return { kind, number: Number(raw.number) }
  }
  if (kind === 'send') {
    return { kind, channel: Number(raw.channel), bus: Number(raw.bus) }
  }
  throw new MixingInputError(`Unknown target kind: ${String(kind)}`)
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

const SETTING_PATH = /^[a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)+$/i

const isSettingPath = (param: unknown): param is MixSettingPath =>
  typeof param === 'string' && SETTING_PATH.test(param)

/** A strip's mute or fader, and a channel's sends (a bus's and the main's `mix/01` are matrix sends: settings). */
const MIX_PARAM_PATH = /^mix\/(?:on|fader)$/
const SEND_PATH = /^mix\/\d{2}\/(?:on|level)$/

const isMixParamPath = (target: MixTarget, path: string) =>
  MIX_PARAM_PATH.test(path) ||
  (target.kind === 'channel' && SEND_PATH.test(path))

/** A setting's path, checked: one a console has, set on its own target. */
function checkSettingPath(target: MixTarget, path: MixSettingPath) {
  if (target.kind === 'console' && isStripAddress(`/${path}`)) {
    throw new MixingInputError(`${path} is a strip's: set it on its strip`)
  }
  if (target.kind !== 'console' && isMixParamPath(target, path)) {
    throw new MixingInputError(
      `${path} is a mute or a fader: set \`on\` or \`level\` (on a send's target for a send)`,
    )
  }
  findSetting(target, path)
}

function parseSetting(target: MixTarget, path: MixSettingPath, value: unknown) {
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new MixingInputError(`${path} needs a number or a choice`)
  }
  checkSettingPath(target, path)
  return { target, param: path, value: checkSettingValue(target, path, value) }
}

/** A parameter without a value (`{ target, param }`), checked like a value's. */
export function parseMixParam(
  raw: unknown,
): Pick<MixValue, 'target' | 'param'> {
  if (!isObject(raw))
    throw new MixingInputError('A parameter must be an object')
  const target = parseTarget(raw.target)
  if (raw.param === 'on' || raw.param === 'level') {
    if (target.kind === 'console') {
      throw new MixingInputError('The console target sets only settings')
    }
    return { target, param: raw.param }
  }
  if (!isSettingPath(raw.param)) {
    throw new MixingInputError('A parameter is `on`, `level` or a setting path')
  }
  checkSettingPath(target, raw.param)
  return { target, param: raw.param }
}

/** One typed mix value; throws MixingInputError on anything else. */
export function parseMixValue(raw: unknown): MixValue {
  if (!isObject(raw)) throw new MixingInputError('A change must be an object')
  const target = parseTarget(raw.target)
  if (raw.param === 'on' && typeof raw.value === 'boolean') {
    return { target, param: 'on', value: raw.value }
  }
  if (raw.param === 'level' && isFiniteNumber(raw.value)) {
    if (raw.value < MIN_DB || raw.value > MAX_DB) {
      throw new MixingInputError(
        `Level ${raw.value} dB is out of range (${MIN_DB} to ${MAX_DB})`,
      )
    }
    return { target, param: 'level', value: raw.value }
  }
  if (isSettingPath(raw.param))
    return parseSetting(target, raw.param, raw.value)
  throw new MixingInputError(
    'A change sets `on` (true or false), `level` (dB, a finite number) or a setting of the console (`eq/1/g`, a number or a choice)',
  )
}

/** The `changes` of an apply request, typed; throws MixingInputError on anything else. */
export function parseMixValues(body: unknown): MixValue[] {
  const changes = isObject(body) ? body.changes : undefined
  if (!Array.isArray(changes) || changes.length === 0) {
    throw new MixingInputError('`changes` must be a non-empty array')
  }
  return changes.map(parseMixValue)
}
