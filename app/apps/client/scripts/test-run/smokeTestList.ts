import { execFileSync } from 'node:child_process'

import { CLIENT_DIR } from './repoPaths'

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
      env: { ...process.env, CI: '1', SF_TEST_WORKERS: '1' },
    },
  )
  const { suites } = JSON.parse(json) as { suites: ListedSuite[] }
  const specs = suites.filter((suite) => suite.file.endsWith('.spec.ts'))
  return [...new Set(specs.flatMap((suite) => lines(suite, [])))]
}
