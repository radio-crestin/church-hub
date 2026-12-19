import { MixingInputError } from './console/mixingErrors'
import { parseMixTarget } from './parseMixValues'
import type { MixTarget } from './types'

/** A target from its key (mixTargetKey): `channel:3`, `send:1:5`, `fx:2`, `main`. */
export function parseTargetKey(key: string): MixTarget {
  const [kind, first, second] = key.split(':')
  if (!kind) throw new MixingInputError('A target key is like channel:3')
  if (kind === 'send') {
    return parseMixTarget({ kind, channel: first, bus: second })
  }
  return parseMixTarget({ kind, number: first })
}
