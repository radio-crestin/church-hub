import { createServer } from 'node:net'

import { PORTS_PER_SERVER } from '../../e2e/helpers/server-ports'
import { WORKTREE_E2E_WORKERS } from '../../e2e/helpers/task-port-block'

/** The ports an ExtraServer of a worker's spec takes, past its own (extra-server.ts). */
const EXTRA_SERVER_OFFSETS = [600, 601]

const portIsFree = (port: number) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
    probe.once('error', () => resolve(false))
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)))
  })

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
    const ports = [
      ...Array.from({ length: PORTS_PER_SERVER }, (_, i) => first + i),
      ...EXTRA_SERVER_OFFSETS.map((offset) => first + offset),
    ]
    for (const port of ports) {
      if (!(await portIsFree(port))) {
        process.stdout.write(
          `[test] port ${port} is in use: ${worker} worker(s) instead of ${wanted}\n`,
        )
        return worker
      }
    }
  }
  return wanted
}
