import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

import { missingTests } from './missingTests'
import { PARTS_DIR } from './partsDir'
import { cameToItsEnd, testsPerFile } from '../e2e-shard/testsPerFile'
import { CLIENT_DIR } from '../test-run/repoPaths'

/**
 * Joins the parts' results into one run's: the failures and the totals on
 * stdout, e2e-junit.xml and e2e-report.json. Returns whether every listed
 * test came to its end, naming the files where some didn't: a part that died
 * early must never look like a shorter suite.
 */
export function mergeParts(listed: ReadonlyMap<string, number>): boolean {
  const cli = createRequire(import.meta.url).resolve('@playwright/test/cli')
  const report = `${CLIENT_DIR}e2e-report.json`
  const merge = spawnSync(
    'node',
    [cli, 'merge-reports', '--reporter=dot,junit,json', `${PARTS_DIR}blobs`],
    {
      cwd: CLIENT_DIR,
      stdio: ['ignore', 'pipe', 'inherit'],
      encoding: 'utf8',
      maxBuffer: 1024 ** 3,
      timeout: 10 * 60_000,
      env: {
        ...process.env,
        PLAYWRIGHT_JUNIT_OUTPUT_NAME: `${CLIENT_DIR}e2e-junit.xml`,
        PLAYWRIGHT_JSON_OUTPUT_NAME: report,
      },
    },
  )
  // The test servers' own output is in the parts' logs, and buries the failures here.
  process.stdout.write(
    (merge.stdout ?? '').replace(/^[^\n]*\[WebServer\][^\n]*\n/gm, ''),
  )
  if (merge.status !== 0) {
    process.stdout.write('[test] FAILED: the parts could not be merged\n')
    return false
  }
  const missing = missingTests(
    listed,
    testsPerFile(JSON.parse(readFileSync(report, 'utf8')), cameToItsEnd),
  )
  for (const { file, ran, expected } of missing)
    process.stdout.write(
      `[test] FAILED: ${file} reported ${ran} of its ${expected} tests\n`,
    )
  return missing.length === 0
}
