import { MixingInputError } from './console/mixingErrors'
import type { MixTarget, MixValue } from './types'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

function parseTarget(raw: unknown): MixTarget {
  if (!isObject(raw)) throw new MixingInputError('A change needs a target')
  const { kind } = raw
  if (kind === 'main') return { kind }
  if (kind === 'channel' || kind === 'bus') {
    return { kind, number: Number(raw.number) }
  }
  if (kind === 'send') {
    return { kind, channel: Number(raw.channel), bus: Number(raw.bus) }
  }
  throw new MixingInputError(`Unknown target kind: ${String(kind)}`)
}

/** One typed mix value; throws MixingInputError on anything else. */
export function parseMixValue(raw: unknown): MixValue {
  if (!isObject(raw)) throw new MixingInputError('A change must be an object')
  const target = parseTarget(raw.target)
  if (raw.param === 'on' && typeof raw.value === 'boolean') {
    return { target, param: 'on', value: raw.value }
  }
  if (raw.param === 'level' && typeof raw.value === 'number') {
    return { target, param: 'level', value: raw.value }
  }
  throw new MixingInputError(
    'A change sets `on` (true or false) or `level` (dB, a number)',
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
