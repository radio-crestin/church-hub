import { readFileSync } from 'node:fs'

/** A quick UI test's time, for a file not measured yet. */
const SECONDS_PER_TEST = 3

/**
 * About how many seconds each spec file takes: as measured
 * (e2e/shard-durations.json, refreshed by e2e-durations.ts), else by its
 * number of tests.
 */
export function specSeconds(
  tests: ReadonlyMap<string, number>,
): Map<string, number> {
  const measured = JSON.parse(
    readFileSync(
      new URL('../../e2e/shard-durations.json', import.meta.url),
      'utf8',
    ),
  ) as Record<string, number>
  return new Map(
    [...tests].map(([file, count]) => [
      file,
      measured[file] ?? count * SECONDS_PER_TEST,
    ]),
  )
}
