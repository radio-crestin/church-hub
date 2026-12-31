import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'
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

test('a part that installs no WebKit has no spec that starts it', () => {
  const client = fileURLToPath(new URL('..', import.meta.url))
  const dir = makeTempDir('church-hub-e2e-shard-')
  try {
    const [list, output] = [join(dir, 'list.txt'), join(dir, 'output.txt')]
    execFileSync('bun', ['scripts/e2e-shard.ts', '1/2', list], {
      cwd: client,
      env: { ...process.env, GITHUB_OUTPUT: output },
      timeout: 60_000,
    })
    expect(readFileSync(output, 'utf8')).toBe('webkit=false\n')
    const files = readFileSync(list, 'utf8').trim().split('\n')
    expect(files.length).toBeGreaterThan(0)
    const startIt = files.filter((file) =>
      /\bwebkit\.launch\(/.test(
        readFileSync(join(client, 'e2e', file), 'utf8'),
      ),
    )
    expect(startIt).toEqual([])
  } finally {
    removeTempDir(dir)
  }
})
