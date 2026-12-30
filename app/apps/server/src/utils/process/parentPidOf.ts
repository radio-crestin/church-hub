import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const run = (command: string, args: string[], env = process.env) =>
  execFileSync(command, args, {
    encoding: 'utf8',
    stdio: 'pipe',
    timeout: 10_000,
    windowsHide: true,
    env,
  }).trim()

/**
 * Windows keeps the pid of the program that started this one, also once that
 * one ended. PSModulePath is left out: the one PowerShell 7 sets makes
 * Windows PowerShell load the wrong modules.
 */
function parentOnWindows(pid: number): string {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => name.toLowerCase() !== 'psmodulepath',
    ),
  )
  const query = `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').ParentProcessId`
  return run(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', query],
    env,
  )
}

function parentOnLinux(pid: number): string | undefined {
  const stat = readFileSync(`/proc/${pid}/stat`, 'utf8')
  // `pid (name) state ppid …`: the name may hold spaces and parentheses.
  return stat
    .slice(stat.lastIndexOf(')') + 2)
    .split(' ')
    .at(1)
}

/** The process that started `pid`; throws when the system doesn't tell. */
export function parentPidOf(pid: number): number {
  const parent =
    process.platform === 'win32'
      ? parentOnWindows(pid)
      : process.platform === 'linux'
        ? parentOnLinux(pid)
        : run('ps', ['-p', String(pid), '-o', 'ppid='])
  if (!parent || !/^\d+$/.test(parent)) {
    throw new Error(`No parent process known for ${pid}: "${parent}"`)
  }
  return Number(parent)
}
