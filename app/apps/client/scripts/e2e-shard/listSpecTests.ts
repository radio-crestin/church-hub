import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'

interface ListedSuite {
  file: string
  specs?: { tests: unknown[] }[]
  suites?: ListedSuite[]
}

const countTests = (suite: ListedSuite): number =>
  (suite.specs ?? []).reduce((sum, spec) => sum + spec.tests.length, 0) +
  (suite.suites ?? []).reduce((sum, inner) => sum + countTests(inner), 0)

/**
 * Every spec file the suite would run with `args` (as `--list` sees it,
 * so a project's own file patterns count), with its number of tests over
 * all projects. Setup files are left out: they run as dependencies.
 */
export function listSpecTests(
  cwd: string,
  args: string[],
): Map<string, number> {
  const cli = createRequire(import.meta.url).resolve('@playwright/test/cli')
  const json = execFileSync(
    'node',
    [cli, 'test', '--list', '--reporter=json', ...args],
    {
      cwd,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'inherit'],
      timeout: 180_000,
    },
  )
  const { suites } = JSON.parse(json) as { suites: ListedSuite[] }
  const tests = new Map<string, number>()
  for (const suite of suites) {
    if (suite.file.endsWith('.setup.ts')) continue
    const file = suite.file.split('\\').join('/')
    tests.set(file, (tests.get(file) ?? 0) + countTests(suite))
  }
  return tests
}
