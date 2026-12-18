import type { ChildProcess } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { e2eRunDir } from './run-dir'

/**
 * A fresh folder inside this run's own temp folder (run-dir.ts), which the
 * run's globalTeardown removes with everything in it, even when a test
 * failed, timed out or never reached its own clean-up. Remove it sooner with
 * removeTempDir when the spec is done with it, so a long run's temp stays small.
 */
export function makeTempDir(prefix: string): string {
  const runDir = e2eRunDir()
  mkdirSync(runDir, { recursive: true })
  return mkdtempSync(join(runDir, prefix))
}

/** Kills the processes and waits until they have exited, so their files unlock. */
export async function killAndWait(children: ChildProcess[]): Promise<void> {
  await Promise.all(
    children.map(
      (child) =>
        new Promise<void>((resolve) => {
          if (child.exitCode !== null || child.signalCode !== null)
            return resolve()
          child.once('exit', () => resolve())
          child.kill('SIGKILL')
        }),
    ),
  )
}

/**
 * Removes a temp folder, retrying while Windows still holds a file in it
 * (a just-killed server's SQLite database), and fails loudly if it cannot.
 */
export function removeTempDir(dir: string): void {
  rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
}
