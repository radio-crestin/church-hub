import { detectSystem } from '../../../../../landing/src/client/detectSystem'
import { latestDownloads } from '../../../../../landing/src/client/downloads'
import {
  chooseInstaller,
  type InstallerNote,
} from '../../../../../landing/src/release/chooseInstaller'
import type {
  Download,
  Platform,
} from '../../../../../landing/src/release/pickDownloads'

export interface NativeInstaller {
  /** This computer's installer; none when the latest release has none for it. */
  download?: { platform: Platform; installer: Download }
  /** What the landing page says beside its button (an Intel Mac, Windows on ARM). */
  note?: InstallerNote
  /** The Intel Mac's installer, for the browsers that can't tell the chip. */
  intel?: Download
}

/**
 * The installer for the visitor's system and chip from the latest release,
 * as the landing page's download button picks it (and the same cached
 * answer from GitHub).
 */
export async function findNativeInstaller(): Promise<NativeInstaller> {
  const [system, downloads] = await Promise.all([
    detectSystem(),
    latestDownloads(),
  ])
  const choice = chooseInstaller(system, downloads.byPlatform)
  const platform = choice?.platform
  const installer = platform && downloads.byPlatform[platform]
  return {
    download: platform && installer ? { platform, installer } : undefined,
    note: choice?.note,
    intel: downloads.byPlatform['macos-x64'],
  }
}
