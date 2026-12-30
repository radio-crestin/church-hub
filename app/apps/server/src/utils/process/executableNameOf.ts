import { execFileSync } from 'node:child_process'
import { readlinkSync } from 'node:fs'
import { basename } from 'node:path'

const run = (command: string, args: string[]) =>
  execFileSync(command, args, { stdio: 'pipe', timeout: 5000 }).toString()

/**
 * The file name of process `pid`'s executable (not its command line, which
 * any process can fill), or null when it is gone. Linux reads its exe link
 * (`ps` cuts names at 15 characters); Windows its image name.
 */
export function executableNameOf(pid: number): string | null {
  try {
    if (process.platform === 'linux') {
      // An update replaces the file of a program that still runs.
      return basename(readlinkSync(`/proc/${pid}/exe`)).replace(
        / \(deleted\)$/,
        '',
      )
    }
    if (process.platform === 'win32') {
      const row = run('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'])
      const image = row.match(/^"([^"]+)"/)?.[1]
      return image ?? null
    }
    const path = run('ps', ['-p', String(pid), '-o', 'comm=']).trim()
    return path ? basename(path) : null
  } catch {
    // No such process (ps exits 1), or no right to read its link.
    return null
  }
}
