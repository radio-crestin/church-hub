import { spawnSync } from 'node:child_process'

import type { UnitSuite } from './affectedRules'
import { REPO_ROOT } from './repoPaths'

/** Runs the kept unit-test suites in turn; returns whether they all passed. */
export function runUnitSuites(suites: Iterable<UnitSuite>): boolean {
  let passed = true
  for (const suite of suites) {
    process.stdout.write(
      `\n[test] ${suite.name}: ${suite.command.join(' ')} in ${suite.cwd}\n`,
    )
    const [command, ...args] = suite.command
    const run = spawnSync(command as string, args, {
      cwd: `${REPO_ROOT}${suite.cwd}`,
      stdio: 'inherit',
      timeout: 15 * 60_000,
    })
    if (run.status !== 0) passed = false
  }
  return passed
}
