import type { ChildProcess } from 'node:child_process'

import { killProcessTree } from './kill-process-tree'

/**
 * Kills the processes (spawnTracked: with whatever they started) and waits
 * until they have exited, so their ports free and their files unlock.
 */
export async function killAndWait(children: ChildProcess[]): Promise<void> {
  await Promise.all(
    children.map(
      (child) =>
        new Promise<void>((resolve) => {
          if (child.exitCode !== null || child.signalCode !== null)
            return resolve()
          child.once('exit', () => resolve())
          if (child.pid) killProcessTree(child.pid)
          else child.kill('SIGKILL')
        }),
    ),
  )
}
