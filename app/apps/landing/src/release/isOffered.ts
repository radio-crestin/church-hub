import type { Downloads, Platform } from './pickDownloads'

/** Listed only when a release has one: no build makes it yet. */
const OPTIONAL_PLATFORMS: readonly Platform[] = ['windows-arm64']

/**
 * Whether the page lists a system: only one with an installer, or, while no
 * version is known, every system that usually has one.
 */
export function isOffered(platform: Platform, downloads: Downloads): boolean {
  if (downloads.latest) return Boolean(downloads.byPlatform[platform])
  return !OPTIONAL_PLATFORMS.includes(platform)
}
