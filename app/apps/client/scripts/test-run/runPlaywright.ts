import { spawnSync } from 'node:child_process'

import { CLIENT_DIR } from './repoPaths'
import { WORKERS_DECIDED } from '../../e2e/helpers/e2e-workers'

export interface PlaywrightRun {
  /** Spec files relative to e2e/, or a `--test-list` file's lines. */
  args: string[]
  workers: number
  retries: number
  testPort: number
}

/**
 * Runs Playwright against the built client, one test server per worker,
 * reporting to stdout (list), e2e-junit.xml and e2e-report.json, which
 * Superfactory's test runs and the shard timings read. Returns its exit code.
 */
export function runPlaywright({
  args,
  workers,
  retries,
  testPort,
}: PlaywrightRun): number {
  const run = spawnSync(
    'bunx',
    [
      'playwright',
      'test',
      `--workers=${workers}`,
      `--retries=${retries}`,
      '--reporter=list,junit,json',
      ...args,
    ],
    {
      cwd: CLIENT_DIR,
      stdio: 'inherit',
      env: {
        ...process.env,
        CI: '1',
        [WORKERS_DECIDED]: String(workers),
        TEST_PORT: String(testPort),
        PLAYWRIGHT_JUNIT_OUTPUT_NAME: `${CLIENT_DIR}e2e-junit.xml`,
        PLAYWRIGHT_JSON_OUTPUT_NAME: `${CLIENT_DIR}e2e-report.json`,
      },
    },
  )
  return run.status ?? 1
}
