import { getVersion } from '@tauri-apps/api/app'
import { check, type Update } from '@tauri-apps/plugin-updater'

import { compareVersions, readHubReleases } from '~/features/release-notes'
import { isTauri } from '~/utils/isTauri'
import { createLogger } from '~/utils/logger'
import { isMoveToAppleSilicon } from '../utils/isMoveToAppleSilicon'

const logger = createLogger('app-update')

export interface UpdateInfo {
  currentVersion: string
  latestVersion: string
  hasUpdate: boolean
  releaseNotes: string
  publishedAt: string
  /**
   * True when the updater holds a signed build for this machine. Only ever
   * in the desktop app: a browser tab can read about a release, not apply it.
   */
  installable: boolean
  /**
   * True when this is the Intel version on an Apple silicon Mac and the
   * update is the Apple silicon build of the version it already runs.
   */
  movesToAppleSilicon: boolean
}

export interface UpdateCheck {
  info: UpdateInfo
  /** The updater's handle for downloading and installing, when installable. */
  update: Update | null
}

/**
 * Fetches the current app version
 */
export async function getCurrentVersion(): Promise<string> {
  if (isTauri()) {
    try {
      return await getVersion()
    } catch {
      return 'Unknown'
    }
  }
  return __appVersion
}

function upToDate(currentVersion: string): UpdateInfo {
  return {
    currentVersion,
    latestVersion: currentVersion,
    hasUpdate: false,
    releaseNotes: '',
    publishedAt: '',
    installable: false,
    movesToAppleSilicon: false,
  }
}

/**
 * Desktop: the updater plugin reads the signed manifest of the latest
 * published release (`latest.json`, from the hub, else from GitHub:
 * tauri.conf.json), compares versions as semver in Rust and hands back a
 * handle for the download when a newer build exists for this machine.
 */
async function checkWithUpdater(): Promise<UpdateCheck> {
  const update = await check()
  if (!update) {
    return { info: upToDate(await getCurrentVersion()), update: null }
  }

  // The manifest's own timestamp is what the workflow wrote; the plugin's
  // formatted copy is the fallback.
  const publishedAt =
    typeof update.rawJson.pub_date === 'string'
      ? update.rawJson.pub_date
      : (update.date ?? '')

  return {
    info: {
      currentVersion: update.currentVersion,
      latestVersion: update.version,
      hasUpdate: true,
      releaseNotes: update.body ?? '',
      publishedAt,
      installable: true,
      movesToAppleSilicon: isMoveToAppleSilicon(update),
    },
    update,
  }
}

/**
 * What the hub says of the latest release, with nothing to install: for a
 * browser tab, which controls the app from another machine, and for a computer
 * the updater has no installer for.
 */
async function checkWithHub(currentVersion: string): Promise<UpdateInfo> {
  const { latest, releases } = await readHubReleases()
  const release = releases.find(({ tag }) => tag === latest)
  if (!release) return upToDate(currentVersion)

  const latestVersion = release.tag.replace(/^v/, '')
  return {
    currentVersion,
    latestVersion,
    hasUpdate: compareVersions(latestVersion, currentVersion) > 0,
    releaseNotes: release.notes,
    publishedAt: release.publishedAt,
    installable: false,
    movesToAppleSilicon: false,
  }
}

/**
 * Checks for a newer release. A failed check reads as "up to date" rather
 * than an error: the check runs on its own every hour, and a machine that
 * is offline for a while should not keep announcing a problem.
 */
export async function checkForUpdates(): Promise<UpdateCheck> {
  if (isTauri()) {
    try {
      return await checkWithUpdater()
    } catch (error) {
      // Offline, or a release with no installer for this computer: the hub
      // tells which, so the second never reads as "up to date".
      logger.warn('The updater could not check:', error)
    }
  }

  const currentVersion = await getCurrentVersion()
  try {
    return { info: await checkWithHub(currentVersion), update: null }
  } catch (error) {
    logger.warn('Update check failed (offline?):', error)
    return { info: upToDate(currentVersion), update: null }
  }
}
