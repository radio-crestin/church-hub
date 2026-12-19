import { execFileSync } from 'node:child_process'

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
      // 128: no such process.
      if ((error as { status?: number }).status !== 128) throw error
    }
    return
  }
  try {
    process.kill(-pid, 'SIGKILL')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
  }
}
