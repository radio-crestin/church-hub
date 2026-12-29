import { MixingInputError } from './console/mixingErrors'
import type { MixTarget, MixValue, StripKind } from './types'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const NUMBERED: ReadonlySet<string> = new Set<
  Exclude<StripKind, 'main'> | 'fx' | 'headamp'
>([
  'channel',
  'auxin',
  'fxreturn',
  'bus',
  'fxsend',
  'matrix',
  'extramain',
  'dca',
  'fx',
  'headamp',
])

/** One typed target; throws MixingInputError on anything else. */
export function parseMixTarget(raw: unknown): MixTarget {
  if (!isObject(raw)) throw new MixingInputError('A change needs a target')
  const { kind } = raw
  if (kind === 'main' || kind === 'console') return { kind }
  if (kind === 'send') {
    return { kind, channel: Number(raw.channel), bus: Number(raw.bus) }
  }
  if (typeof kind === 'string' && NUMBERED.has(kind)) {
    return { kind, number: Number(raw.number) } as MixTarget
  }
  throw new MixingInputError(`Unknown target kind: ${String(kind)}`)
}

/**
 * One typed mix value; throws MixingInputError on anything else. Whether the
 * console has the parameter and takes the value is checked when it is written.
 */
export function parseMixValue(raw: unknown): MixValue {
  if (!isObject(raw)) throw new MixingInputError('A change must be an object')
  const target = parseMixTarget(raw.target)
  const { param, value } = raw
  if (typeof param !== 'string' || param === '') {
    throw new MixingInputError('A change names its parameter (`param`)')
  }
  if (
    typeof value !== 'boolean' &&
    typeof value !== 'string' &&
    !(typeof value === 'number' && Number.isFinite(value))
  ) {
    throw new MixingInputError(
      'A change sets a value: true or false, a number or a text',
    )
  }
  return { target, param, value }
}

/** The `changes` of an apply request, typed; throws MixingInputError on anything else. */
export function parseMixValues(body: unknown): MixValue[] {
  const changes = isObject(body) ? body.changes : undefined
  if (!Array.isArray(changes) || changes.length === 0) {
    throw new MixingInputError('`changes` must be a non-empty array')
  }
  return changes.map(parseMixValue)
}
