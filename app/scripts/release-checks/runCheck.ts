import { constants, getPriority, setPriority } from 'node:os'

import type { Check } from './checks'
import { REPO_ROOT } from './repoRoot'

/** Runs one check, prints its output whole as it ends, and says whether it passed. */
export async function runCheck(
  { cwd, command, env }: Check,
  priority = constants.priority.PRIORITY_NORMAL,
): Promise<boolean> {
  const child = Bun.spawn(command, {
    cwd: `${REPO_ROOT}${cwd}`,
    env: { ...process.env, ...env },
    stdout: 'pipe',
    stderr: 'pipe',
  })
  if (priority > getPriority()) setPriority(child.pid, priority)
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  process.stdout.write(
    `\n[check] ${command.join(' ')} in ${cwd}: ${code === 0 ? 'passed' : `FAILED (exit ${code})`}\n${out}${err}`,
  )
  return code === 0
}
