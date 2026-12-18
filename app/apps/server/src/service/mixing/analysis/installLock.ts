import {
  existsSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'

/** No install runs this long: an older lock's pid is a reused one, after a restart. */
const MAX_LOCK_AGE_MS = 24 * 60 * 60_000

/** Whether the process that wrote a lock still runs (EPERM: it does, as another user). */
function holderRuns(file: string): boolean {
  const pid = Number(readFileSync(file, 'utf8').trim())
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/**
 * The lock file one install at a time holds (the app and an MCP bridge may
 * both try). It is held while the process that took it runs, however long
 * the install takes; a server killed mid-install leaves a lock nobody holds.
 */
export const installLock = {
  held(file: string): boolean {
    return (
      existsSync(file) &&
      Date.now() - statSync(file).mtimeMs < MAX_LOCK_AGE_MS &&
      holderRuns(file)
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
