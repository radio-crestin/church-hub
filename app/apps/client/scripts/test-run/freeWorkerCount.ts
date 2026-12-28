import { portsAreFree } from './portsAreFree'
import { PORTS_PER_SERVER } from '../../e2e/helpers/server-ports'
import { WORKTREE_E2E_WORKERS } from '../../e2e/helpers/task-port-block'

/**
 * How many of `wanted` workers fit from `basePort` on: the ones past a task's
 * own block (two) run on the next task's ports, so each takes them only while
 * nothing listens there. A test server frees its ports on start, killing
 * whatever held them: another task's running app, say.
 */
export async function freeWorkerCount(
  basePort: number,
  wanted: number,
): Promise<number> {
  for (let worker = WORKTREE_E2E_WORKERS; worker < wanted; worker++) {
    const first = basePort + worker * PORTS_PER_SERVER
    if (!(await portsAreFree(first))) {
      process.stdout.write(
        `[test] ports from ${first} are in use: ${worker} worker(s) instead of ${wanted}\n`,
      )
      return worker
    }
  }
  return wanted
}
