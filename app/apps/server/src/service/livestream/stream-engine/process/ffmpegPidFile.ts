import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { getDatabasePath } from '../../../../utils/paths'

/**
 * Where the running stream's FFmpeg pid is kept, next to this server's
 * database (each test server has its own), so a server that died without
 * stopping it finds it at its next start (killOrphanedFfmpeg).
 */
const pidFile = () => join(dirname(getDatabasePath()), 'stream-engine.pid')

export function rememberFfmpegPid(pid: number): void {
  writeFileSync(pidFile(), String(pid))
}

export function forgetFfmpegPid(): void {
  rmSync(pidFile(), { force: true })
}

/** The pid kept, or null. */
export function readFfmpegPid(): number | null {
  try {
    const pid = Number.parseInt(readFileSync(pidFile(), 'utf8'), 10)
    return Number.isInteger(pid) && pid > 0 ? pid : null
  } catch {
    return null
  }
}
