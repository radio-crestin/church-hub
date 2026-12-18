import { existsSync, rmSync, statSync, writeFileSync } from 'node:fs'

/** An install older than this holds no lock any more (a server killed mid-install). */
const STALE_LOCK_MS = 60 * 60_000

/** The lock file one install at a time holds (the app and an MCP bridge may both try). */
export const installLock = {
  held(file: string): boolean {
    return (
      existsSync(file) && Date.now() - statSync(file).mtimeMs < STALE_LOCK_MS
    )
  },
  take(file: string): boolean {
    if (existsSync(file) && !installLock.held(file))
      rmSync(file, { force: true })
    try {
      writeFileSync(file, String(process.pid), { flag: 'wx' })
      return true
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false
      throw error
    }
  },
  release(file: string): void {
    rmSync(file, { force: true })
  },
}
