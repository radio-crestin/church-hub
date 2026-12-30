import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

import { isCompiledSidecar } from './isCompiledSidecar'
import { withoutVerbatimPrefix } from './withoutVerbatimPrefix'

/**
 * Gets the application data directory
 * In production (Tauri mode):
 *   - macOS: ~/Library/Application Support/church-hub
 *   - Windows: %APPDATA%/church-hub (e.g., C:\Users\<user>\AppData\Roaming\church-hub)
 *   - Linux: ~/.config/church-hub
 * A local review build passes its own CHURCH_HUB_DATA_DIR instead
 * (app/scripts/review-build.ts), so it never touches the real data.
 * In development, uses the monorepo data directory (app/data)
 */
export function getDataDir(): string {
  if (process.env.TAURI_MODE === 'true') {
    if (process.env.CHURCH_HUB_DATA_DIR) return process.env.CHURCH_HUB_DATA_DIR
    const home = homedir()
    const platform = process.platform

    if (platform === 'darwin') {
      // macOS: ~/Library/Application Support/church-hub
      return join(home, 'Library', 'Application Support', 'church-hub')
    }
    if (platform === 'win32') {
      // Windows: %APPDATA%/church-hub
      const appData = process.env.APPDATA || join(home, 'AppData', 'Roaming')
      return join(appData, 'church-hub')
    }
    // Linux: ~/.config/church-hub
    return join(home, '.config', 'church-hub')
  }
  // Development - use monorepo data directory
  // This file is at: apps/server/src/utils/paths.ts
  // Data dir should be at: app/data (4 levels up + data)
  return join(import.meta.dir, '..', '..', '..', '..', 'data')
}

/**
 * Gets the logs directory
 * In production (Tauri mode), uses <app-data-dir>/logs
 * In development, uses the monorepo logs directory
 */
export function getLogsDir(): string {
  if (process.env.TAURI_MODE === 'true') {
    return join(getDataDir(), 'logs')
  }
  // Development - use monorepo logs directory
  return join(import.meta.dir, '..', '..', '..', '..', 'logs')
}

/** The desktop app with its data where every version keeps it, not a trial build with a folder of its own. */
export const isInstalledApp = (): boolean =>
  process.env.TAURI_MODE === 'true' && !process.env.CHURCH_HUB_DATA_DIR

/**
 * Gets the database file path
 */
export function getDatabasePath(): string {
  return process.env.DATABASE_PATH || join(getDataDir(), 'app.db')
}

/**
 * Gets the resources directory
 * In production (Tauri mode), returns the path to bundled resources: the one
 * the desktop shell passes (CHURCH_HUB_RESOURCES_DIR, from Tauri's own
 * resource_dir; on Linux installers it is <prefix>/lib/Church Hub, not next
 * to the executable), else the layout of the bundle around the executable
 * (the sidecar started alone, as by the smoke test).
 * In development, returns null (use node_modules instead)
 */
export function getResourcesDir(): string | null {
  if (process.env.TAURI_MODE === 'true') {
    if (process.env.CHURCH_HUB_RESOURCES_DIR) {
      return withoutVerbatimPrefix(process.env.CHURCH_HUB_RESOURCES_DIR)
    }
    const execPath = process.execPath
    const platform = process.platform

    if (platform === 'darwin') {
      // macOS: The sidecar binary is at Contents/MacOS/church-hub-sidecar
      // Resources are at Contents/Resources/
      const contentsDir = join(execPath, '..', '..')
      return join(contentsDir, 'Resources')
    }
    if (platform === 'win32') {
      // Windows: Resources are in the same directory as the executable
      return join(execPath, '..')
    }
    // Linux: Resources are in the same directory as the executable
    return join(execPath, '..')
  }
  return null
}

/**
 * The MIDI native module: the bundle's copy (resources/midi-native) in the
 * app, this machine's @julusian/midi prebuild when run from source. Never
 * found by package name in the compiled sidecar, which would look in the
 * folder it was built in: none there without the bundle's.
 */
export function getMidiNativeModulePath(): string | null {
  const resourcesDir = getResourcesDir()
  if (resourcesDir) return join(resourcesDir, 'midi-native', 'midi.node')
  if (isCompiledSidecar()) return null
  const midiPackage = dirname(
    Bun.resolveSync('@julusian/midi', import.meta.dir),
  )
  return join(
    midiPackage,
    'prebuilds',
    `midi-${process.platform}-${process.arch}`,
    'node-napi-v7.node',
  )
}
