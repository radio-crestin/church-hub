/**
 * Refreshes e2e/shard-durations.json, which e2e-shard.ts splits the CI
 * shards by, from the JSON reports a gate run uploads (its
 * e2e-durations-<os>-<shard> artifacts): per spec file, the slowest OS's
 * seconds, so the slowest runner's shards fit their job. Files the reports
 * don't have keep their old time.
 *
 *   gh run download <run-id> --pattern 'e2e-durations-*' --dir <dir>
 *   bun scripts/e2e-durations.ts <dir>/<each artifact>/e2e-report.json
 */
import { readFileSync, writeFileSync } from 'node:fs'

import { fileSeconds } from './e2e-shard/fileSeconds'

const reports = process.argv.slice(2)
if (reports.length === 0) {
  throw new Error('usage: bun scripts/e2e-durations.ts <report.json>...')
}

const durationsFile = new URL('../e2e/shard-durations.json', import.meta.url)
const previous = JSON.parse(readFileSync(durationsFile, 'utf8')) as Record<
  string,
  number
>
const slowest = new Map<string, number>()
for (const path of reports) {
  for (const [file, seconds] of fileSeconds(
    JSON.parse(readFileSync(path, 'utf8')),
  )) {
    slowest.set(file, Math.max(slowest.get(file) ?? 0, seconds))
  }
}
const merged = { ...previous, ...Object.fromEntries(slowest) }
const sorted = Object.fromEntries(
  Object.entries(merged)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([file, seconds]) => [file, Math.round(seconds)]),
)
writeFileSync(durationsFile, `${JSON.stringify(sorted, null, 2)}\n`)
process.stdout.write(
  `${slowest.size} spec files measured from ${reports.length} report(s)\n`,
)
