import { readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'

/** As many days as the Logs viewer and bug reports read back. */
export const LOG_RETENTION_DAYS = 7

const DAILY_LOG = /^(?:server|tauri)-(\d{4}-\d{2}-\d{2})\.log$/

/**
 * Deletes the server's and the desktop shell's daily logs older than
 * {@link LOG_RETENTION_DAYS}, so the logs folder stops growing forever. A file
 * still open elsewhere (Windows) is left for the next day's pass.
 */
export function pruneOldLogs(dir: string, now = new Date()): void {
  const oldest = new Date(now)
  oldest.setUTCDate(oldest.getUTCDate() - (LOG_RETENTION_DAYS - 1))
  const oldestDate = oldest.toISOString().slice(0, 10)
  let names: string[]
  try {
    names = readdirSync(dir)
  } catch {
    return
  }
  // The browser build's node:fs stand-in returns nothing: no folder to prune.
  if (!Array.isArray(names)) return
  for (const name of names) {
    const date = DAILY_LOG.exec(name)?.[1]
    if (!date || date >= oldestDate) continue
    try {
      unlinkSync(join(dir, name))
    } catch (error) {
      // biome-ignore lint/suspicious/noConsole: the file logger can't log itself
      console.warn(`[logs] could not delete old log ${name}:`, error)
    }
  }
}
