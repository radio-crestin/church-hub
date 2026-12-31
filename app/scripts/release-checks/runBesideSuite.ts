import { constants } from 'node:os'

import type { Check } from './checks'
import { REPO_ROOT } from './repoRoot'
import { runCheck } from './runCheck'

/**
 * Runs the browser suite (a command in app/) and the checks at once, then what
 * must run alone, one by one. None stops at another's failure, so one run tells
 * everything. The checks give way to the suite, whose specs wait for a browser.
 */
export async function runBesideSuite(
  suite: string[],
  checks: Check[],
  alone: Check[],
): Promise<boolean> {
  const running = Bun.spawn(suite, {
    cwd: `${REPO_ROOT}app`,
    stdio: ['inherit', 'inherit', 'inherit'],
  })
  const passed = await Promise.all([
    running.exited.then((code) => code === 0),
    ...checks.map((check) => runCheck(check, constants.priority.PRIORITY_LOW)),
  ])
  for (const check of alone) passed.push(await runCheck(check))
  return passed.every(Boolean)
}
