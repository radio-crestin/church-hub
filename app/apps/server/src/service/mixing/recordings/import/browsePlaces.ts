import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** macOS's helper volumes hold no media. */
const SYSTEM_VOLUMES = new Set([
  'Recovery',
  'Preboot',
  'VM',
  'Update',
  'xarts',
  'iSCPreboot',
  'Hardware',
])

/** Mounted drives (a USB disk, an SD card) on macOS. */
function volumes(): Array<{ name: string; path: string }> {
  if (process.platform !== 'darwin' || !existsSync('/Volumes')) return []
  return readdirSync('/Volumes')
    .filter((v) => !SYSTEM_VOLUMES.has(v))
    .map((v) => ({ name: v, path: join('/Volumes', v) }))
}

/** Where sessions usually are: home, Music, Documents, Desktop, Downloads, and mounted drives. */
export function browsePlaces(): Array<{ name: string; path: string }> {
  const home = homedir()
  return [
    { name: 'Home', path: home },
    ...['Music', 'Documents', 'Desktop', 'Downloads'].map((n) => ({
      name: n,
      path: join(home, n),
    })),
    ...volumes(),
  ].filter((p) => existsSync(p.path))
}
