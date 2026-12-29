import { execFileSync } from 'node:child_process'

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ESRCH'
  }
}

/**
 * Kills a process spawnTracked started and everything it started in turn, at
 * once and synchronously (it runs in a worker's exit handler): its process
 * group on macOS and Linux, its tree on Windows. One already gone is fine.
 */
export function killProcessTree(pid: number): void {
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/pid', String(pid), '/T', '/F'], {
        stdio: 'pipe',
        timeout: 10_000,
      })
    } catch (error) {
      // taskkill has one code for a process long gone and another for one
      // that ends as it is being killed: what counts is that it is gone.
      if (isRunning(pid)) throw error
    }
    return
  }
  try {
    process.kill(-pid, 'SIGKILL')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
  }
}
