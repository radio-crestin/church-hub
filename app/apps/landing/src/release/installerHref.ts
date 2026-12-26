import type { Download, Platform } from './pickDownloads'
import { RELEASES_URL } from '../site'

const EXTENSIONS: Record<Platform, string> = {
  'macos-arm64': 'dmg',
  'macos-x64': 'dmg',
  'windows-x64': 'exe',
  'windows-arm64': 'exe',
  'linux-x64': 'AppImage',
}

/**
 * Where a system's installer downloads from: its file on the hub, or, while
 * the page knows no version, the hub's fixed address for the newest one.
 */
export function installerHref(
  platform: Platform,
  installer: Download | undefined,
): string {
  const file =
    installer?.file ?? `latest/church-hub-${platform}.${EXTENSIONS[platform]}`
  return `${RELEASES_URL}/${encodeURI(file)}`
}
