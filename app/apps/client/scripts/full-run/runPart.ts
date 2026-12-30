import { spawn } from 'node:child_process'
import { createWriteStream, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createInterface } from 'node:readline'

import { PARTS_DIR } from './partsDir'
import { WORKERS_DECIDED } from '../../e2e/helpers/e2e-workers'
import { RUN_PREPARED } from '../../e2e/helpers/run-prepared'
import { CLIENT_DIR } from '../test-run/repoPaths'

export interface PartRun {
  number: number
  /** Its tests, as lines of a `--test-list`. */
  tests: string[]
  /** Its test server's first port. */
  port: number
  retries: number
  /** Extra Playwright arguments, e.g. `--grep`. */
  args: string[]
  /** Called with each line that reports a test. */
  onTest: (line: string) => void
}

/** A test's line in Playwright's list: its mark, its number, what it is. */
const TEST_LINE = /^\s*(✓|✘|-|ok|x)\s+\d+\s+(\[.*)$/

const running = new Set<ReturnType<typeof spawn>>()

/** Stops every part under way; each stops its own servers and browsers. */
export function stopParts(): void {
  for (const run of running) run.kill('SIGINT')
}

/**
 * Runs some specs as a Playwright run of their own: one worker, one test
 * server. Its output goes to `part-<n>.log` in the parts folder, its results
 * to `blobs/part-<n>.zip`. Resolves to its exit code.
 */
export function runPart({
  number,
  tests,
  port,
  retries,
  args,
  onTest,
}: PartRun): Promise<number> {
  const name = `${PARTS_DIR}part-${number}`
  writeFileSync(`${name}.txt`, `${tests.join('\n')}\n`)
  const cli = createRequire(import.meta.url).resolve('@playwright/test/cli')
  const run = spawn(
    'node',
    [
      cli,
      'test',
      '--workers=1',
      `--retries=${retries}`,
      '--reporter=list,blob',
      `--output=test-results/part-${number}`,
      ...args,
      '--test-list',
      `${name}.txt`,
    ],
    {
      cwd: CLIENT_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        CI: '1',
        [WORKERS_DECIDED]: '1',
        [RUN_PREPARED]: '1',
        TEST_PORT: String(port),
        PLAYWRIGHT_BLOB_OUTPUT_FILE: `${PARTS_DIR}blobs/part-${number}.zip`,
      },
    },
  )
  running.add(run)
  const log = createWriteStream(`${name}.log`)
  run.stderr.pipe(log, { end: false })
  createInterface({ input: run.stdout }).on('line', (line) => {
    log.write(`${line}\n`)
    const test = line.match(TEST_LINE)
    if (test) onTest(`${test[1]} ${test[2]}`)
  })
  return new Promise((resolve, reject) => {
    run.once('error', reject)
    run.once('close', (code) => {
      running.delete(run)
      log.end()
      resolve(code ?? 1)
    })
  })
}
