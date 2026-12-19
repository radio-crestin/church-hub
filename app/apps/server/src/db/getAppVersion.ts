import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The running app's version: the desktop shell passes it (APP_VERSION); in
 * development it is read from tauri.conf.json. Null when neither says.
 */
export function getAppVersion(): string | null {
  if (process.env.APP_VERSION) return process.env.APP_VERSION

  // This file is at: apps/server/src/db/getAppVersion.ts
  // tauri.conf.json is at: app/tauri/tauri.conf.json
  try {
    const tauriConfPath = join(
      import.meta.dir,
      '..',
      '..',
      '..',
      '..',
      'tauri',
      'tauri.conf.json',
    )
    const conf = JSON.parse(readFileSync(tauriConfPath, 'utf8'))
    return conf.version || null
  } catch {
    return null
  }
}
