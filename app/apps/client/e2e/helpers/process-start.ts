import { execFileSync } from 'node:child_process'

/**
 * What tells this process apart from a later one given the same pid: its start
 * time on macOS and Linux, its image name on Windows; null when no process has
 * the pid. A leftover is killed only while it still matches, never a stranger
 * that reused its pid.
 */
export function processStart(pid: number): string | null {
  const output =
    process.platform === 'win32'
      ? run('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'])
      : run('ps', ['-o', 'lstart=', '-p', String(pid)])
  // tasklist answers "INFO: No tasks are running…" when there is none.
  if (!output || output.startsWith('INFO:')) return null
  return process.platform === 'win32' ? output.split(',')[0] : output
}

function run(command: string, args: string[]): string {
  try {
    return execFileSync(command, args, {
      stdio: 'pipe',
      timeout: 10_000,
      encoding: 'utf8',
    }).trim()
  } catch (error) {
    // ps exits 1 when no process has the pid.
    if ((error as { status?: number }).status === 1) return ''
    throw error
  }
}
