import type { UnitSuite } from './affectedRules'
import { REPO_ROOT } from './repoPaths'
import { runQuietly } from './runQuietly'

/** Runs the kept unit-test suites side by side; resolves to whether they all passed. */
export async function runUnitSuites(
  suites: Iterable<UnitSuite>,
): Promise<boolean> {
  const passed = await Promise.all(
    [...suites].map(({ name, command, cwd }) =>
      runQuietly({ name, command, cwd: `${REPO_ROOT}${cwd}` }),
    ),
  )
  return passed.every(Boolean)
}
