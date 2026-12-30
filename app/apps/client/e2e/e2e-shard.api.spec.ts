import { expect, test } from '@playwright/test'

import { balanceShards } from '../scripts/e2e-shard/balanceShards'

/**
 * T-473: GitHub runs the suite in parts, each on a machine of its own. A file
 * left out of every part would never run there, and nobody would see it.
 */

const weights = new Map(
  Array.from({ length: 60 }, (_, i) => [`spec-${i}.spec.ts`, (i * 37) % 101]),
)
const webkit = ['spec-7.spec.ts', 'spec-31.spec.ts', 'spec-44.spec.ts']

test('every file is in exactly one part, whatever the number of parts', () => {
  for (const total of [1, 2, 4, 8, 70]) {
    const parts = balanceShards(weights, total, 180, webkit)
    expect(parts).toHaveLength(total)
    expect(parts.flat().sort(), `${total} parts`).toEqual(
      [...weights.keys()].sort(),
    )
    expect(parts.at(-1)).toEqual(expect.arrayContaining(webkit))
  }
})
