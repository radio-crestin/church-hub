import { execFileSync } from 'node:child_process'

import { CLIENT_DIR } from './repoPaths'
import { WORKERS_DECIDED } from '../../e2e/helpers/e2e-workers'

interface ListedSuite {
  title: string
  file: string
  specs?: { title: string }[]
  suites?: ListedSuite[]
}

/** Each test's `file › describe › title` line, as `--test-list` reads it. */
const lines = (suite: ListedSuite, titles: string[]): string[] => [
  ...(suite.specs ?? []).map((spec) =>
    [suite.file, ...titles, spec.title].join(' › '),
  ),
  ...(suite.suites ?? []).flatMap((inner) =>
    lines(inner, [...titles, inner.title]),
  ),
]

/** Set by a running Playwright: its worker, and where its reports go. */
const RUN_ONLY = /^TEST_(WORKER|PARALLEL)_INDEX$|^PLAYWRIGHT_\w+_OUTPUT_/

/**
 * The listing's own environment: one server, its JSON on stdout, even when a
 * running suite (the test:affected spec) asks for it.
 */
function listingEnv(): NodeJS.ProcessEnv {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !RUN_ONLY.test(key)),
  )
  return { ...env, CI: '1', [WORKERS_DECIDED]: '1' }
}

/**
 * The @smoke tests (chromium), as `--test-list` lines: the set a change
 * nothing else covers runs. The login setup they depend on runs on its own,
 * so it is left out.
 */
export function smokeTestList(): string[] {
  const json = execFileSync(
    'bunx',
    [
      'playwright',
      'test',
      '--list',
      '--grep',
      '@smoke',
      '--project=chromium',
      '--reporter=json',
    ],
    {
      cwd: CLIENT_DIR,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'inherit'],
      timeout: 180_000,
      env: listingEnv(),
    },
  )
  const { suites } = JSON.parse(json) as { suites: ListedSuite[] }
  const specs = suites.filter((suite) => suite.file.endsWith('.spec.ts'))
  return [...new Set(specs.flatMap((suite) => lines(suite, [])))]
}
