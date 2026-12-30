import { readFileSync } from 'node:fs'

/** A quick UI test's time, for a file not measured yet. */
const SECONDS_PER_TEST = 3

/**
 * About how many seconds each spec file takes: as measured
 * (e2e/shard-durations.json, refreshed by e2e-durations.ts), else, and for a
 * file only some of whose tests run (not `whole`), by its number of tests.
 */
export function specSeconds(
  tests: ReadonlyMap<string, number>,
  whole: (file: string) => boolean = () => true,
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
      (whole(file) ? measured[file] : undefined) ?? count * SECONDS_PER_TEST,
    ]),
  )
}
