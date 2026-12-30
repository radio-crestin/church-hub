/**
 * Writes the spec files of one CI shard to a test list (`--test-list`),
 * split by how long each file took (e2e/shard-durations.json, refreshed by
 * e2e-durations.ts) so every shard takes about as long. Playwright's own
 * `--shard` splits by number of tests in file order, which put every phone
 * spec that waits for its first sync into the last shard (80 min of a
 * 90-min job against 12 for the first, 2026-12-14). A file not measured
 * yet counts by its number of tests (specSeconds.ts).
 *
 *   bun scripts/e2e-shard.ts <current>/<total> <list-file> [playwright args]
 *
 * The playwright args (e.g. --grep-invert @obs) are the ones the run uses,
 * so the files listed are the ones it runs.
 *
 * The first shard gets less: it also starts the compiled sidecar. The files
 * WebKit runs are all in the last one, the only one that installs it: on
 * GitHub the step's `webkit` output says whether this is it.
 */
import { appendFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { balanceShards } from './e2e-shard/balanceShards'
import { listSpecTests } from './e2e-shard/listSpecTests'
import { specSeconds } from './e2e-shard/specSeconds'
import { WEBKIT_SPECS } from '../e2e/helpers/webkit-specs'

/** The compiled sidecar's check, 1 to 2 minutes, in which two tests at once would run. */
const SIDECAR_CHECK_SECONDS = 180

const [shardArg, listFile, ...playwrightArgs] = process.argv.slice(2)
const [current, total] = (shardArg ?? '').split('/').map(Number)
if (!listFile || !(total >= 1 && current >= 1 && current <= total)) {
  throw new Error(
    'usage: bun scripts/e2e-shard.ts <current>/<total> <list-file> [playwright args]',
  )
}

const clientDir = fileURLToPath(new URL('..', import.meta.url))
const weights = specSeconds(listSpecTests(clientDir, playwrightArgs))
const webkitFiles = [...weights.keys()].filter((file) =>
  WEBKIT_SPECS.test(`/${file}`),
)
const shard = balanceShards(weights, total, SIDECAR_CHECK_SECONDS, webkitFiles)[
  current - 1
] as string[]
const webkit = webkitFiles.some((file) => shard.includes(file))
if (process.env.GITHUB_OUTPUT)
  appendFileSync(process.env.GITHUB_OUTPUT, `webkit=${webkit}\n`)
const seconds = shard.reduce((sum, file) => sum + (weights.get(file) ?? 0), 0)
writeFileSync(listFile, `${shard.join('\n')}\n`)
process.stdout.write(
  `Shard ${current}/${total}: ${shard.length} of ${weights.size} spec files, about ${Math.round(seconds / 60)} min of tests${webkit ? ', WebKit too' : ''}\n`,
)
