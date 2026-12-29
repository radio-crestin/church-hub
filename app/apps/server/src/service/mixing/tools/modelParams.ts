import type { MixFields } from './writeFields'

/**
 * A loaded model's own parameters by number (1-based), under the block that
 * holds it: `{ 2: 40 }` is `{ 'par/02': 40 }`. A choice also by its word
 * ("1/4": applyMix writes its index).
 */
export function modelParams(
  params: Record<string, number | string> | undefined,
): MixFields {
  return Object.fromEntries(
    Object.entries(params ?? {}).map(([n, value]) => [
      `par/${n.padStart(2, '0')}`,
      value,
    ]),
  )
}
