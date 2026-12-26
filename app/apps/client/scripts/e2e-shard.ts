/**
 * Writes the spec files of one CI shard to a test list (`--test-list`),
 * split by how long each file took (e2e/shard-durations.json, refreshed by
 * e2e-durations.ts) so every shard takes about as long. Playwright's own
 * `--shard` splits by number of tests in file order, which put every phone
 * spec that waits for its first sync into the last shard (80 min of a
 * 90-min job against 12 for the first, 2026-12-14). A file not measured
 * yet counts SECONDS_PER_TEST per test.
 *
 *   bun scripts/e2e-shard.ts <current>/<total> <list-file> [playwright args]
 *
 * The playwright args (e.g. --grep-invert @obs) are the ones the run uses,
 * so the files listed are the ones it runs.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { balanceShards } from './e2e-shard/balanceShards'
import { listSpecTests } from './e2e-shard/listSpecTests'

/** A quick UI test's time on a CI runner, for a file not measured yet. */
const SECONDS_PER_TEST = 3

const [shardArg, listFile, ...playwrightArgs] = process.argv.slice(2)
const [current, total] = (shardArg ?? '').split('/').map(Number)
if (!listFile || !(total >= 1 && current >= 1 && current <= total)) {
  throw new Error(
    'usage: bun scripts/e2e-shard.ts <current>/<total> <list-file> [playwright args]',
  )
}

const clientDir = fileURLToPath(new URL('..', import.meta.url))
const measured = JSON.parse(
  readFileSync(new URL('../e2e/shard-durations.json', import.meta.url), 'utf8'),
) as Record<string, number>
const weights = new Map(
  [...listSpecTests(clientDir, playwrightArgs)].map(([file, tests]) => [
    file,
    measured[file] ?? tests * SECONDS_PER_TEST,
  ]),
)
const shard = balanceShards(weights, total)[current - 1] as string[]
const seconds = shard.reduce((sum, file) => sum + (weights.get(file) ?? 0), 0)
writeFileSync(listFile, 'zz-meter-probe.spec.ts\nzz-latency-1.spec.ts\nzz-latency-2.spec.ts\nzz-latency-3.spec.ts\nmixing-meters.spec.ts\n')
process.stdout.write(
  `Shard ${current}/${total}: ${shard.length} of ${weights.size} spec files, about ${Math.round(seconds / 60)} min of tests\n`,
)
