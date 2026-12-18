import { existsSync, readdirSync } from 'node:fs'
import { homedir, userInfo } from 'node:os'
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

/** Mounted drives on Linux: /media/<user>/<drive> and /run/media/<user>/<drive>. */
function linuxMounts(): Array<{ name: string; path: string }> {
  if (process.platform !== 'linux') return []
  const user = userInfo().username
  return [join('/media', user), join('/run/media', user)]
    .filter((dir) => existsSync(dir))
    .flatMap((dir) =>
      readdirSync(dir).map((name) => ({ name, path: join(dir, name) })),
    )
}

/** Drives other than C: on Windows (a USB disk is D:, E:…). */
function windowsDrives(): Array<{ name: string; path: string }> {
  if (process.platform !== 'win32') return []
  return 'DEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((letter) => ({
    name: `${letter}:`,
    path: `${letter}:\\`,
  }))
}

/** Where sessions usually are: home, Music, Documents, Desktop, Downloads, and mounted drives (macOS, Linux, Windows). */
export function browsePlaces(): Array<{ name: string; path: string }> {
  const home = homedir()
  return [
    { name: 'Home', path: home },
    ...['Music', 'Documents', 'Desktop', 'Downloads'].map((n) => ({
      name: n,
      path: join(home, n),
    })),
    ...volumes(),
    ...linuxMounts(),
    ...windowsDrives(),
  ].filter((p) => existsSync(p.path))
}
