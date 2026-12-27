import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'

import { testsPerFile } from './testsPerFile'

/**
 * Every spec file the suite would run with `args` (as `--list` sees it,
 * so a project's own file patterns count), with its number of tests over
 * all projects.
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
  return testsPerFile(JSON.parse(json))
}
