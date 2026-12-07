/**
 * The installers the landing page offers, picked from GitHub's releases.
 * Runs at build time (baked into the page) and in the browser (refreshed
 * from the API), so it is plain data in, plain data out.
 */

export const PLATFORMS = [
  'macos-arm64',
  'macos-x64',
  'windows-x64',
  'windows-arm64',
  'linux-x64',
] as const
export type Platform = (typeof PLATFORMS)[number]

/** Listed only when a release has one: no build makes it yet. */
export const OPTIONAL_PLATFORMS: readonly Platform[] = ['windows-arm64']

/** The fields of GitHub's release JSON the page uses. */
export interface GitHubRelease {
  tag_name: string
  draft: boolean
  prerelease: boolean
  published_at: string | null
  html_url: string
  assets: { name: string; browser_download_url: string; size?: number }[]
}

export interface Download {
  url: string
  version: string
  publishedAt: string
  /** In bytes, when GitHub says. */
  size?: number
  /** From a pre-release: the page says it is a test version. */
  prerelease: boolean
}

export interface Downloads {
  /** The newest stable release: its version and date head the page. */
  latest?: { version: string; publishedAt: string; url: string }
  byPlatform: Partial<Record<Platform, Download>>
}

/** Version tags only: not the media or PR-build pre-releases. */
const VERSION_TAG = /^v(\d+\.\d+\.\d+)$/

/** `church-hub-macos-arm64-v-0.1.102.dmg`: assets are named by version. */
function assetFor(release: GitHubRelease, platform: Platform) {
  return release.assets.find((asset) =>
    asset.name.startsWith(`church-hub-${platform}-v-`),
  )
}

function published(releases: GitHubRelease[]) {
  return releases.filter(
    (release) =>
      !release.draft &&
      release.published_at &&
      VERSION_TAG.test(release.tag_name),
  )
}

/** Newest first; a stable release before any pre-release. */
function byPreference(releases: GitHubRelease[]) {
  const newest = [...releases].sort((a, b) =>
    (b.published_at ?? '').localeCompare(a.published_at ?? ''),
  )
  return [
    ...newest.filter((release) => !release.prerelease),
    ...newest.filter((release) => release.prerelease),
  ]
}

function versionOf(release: GitHubRelease) {
  return release.tag_name.replace(VERSION_TAG, '$1')
}

/**
 * Each platform's installer from the newest stable release that has one,
 * else from the newest pre-release that has one (Linux builds skipped some
 * stable releases).
 */
export function pickDownloads(releases: GitHubRelease[]): Downloads {
  const candidates = byPreference(published(releases))
  const latestStable = candidates.find((release) => !release.prerelease)
  const byPlatform: Downloads['byPlatform'] = {}
  for (const platform of PLATFORMS) {
    for (const release of candidates) {
      const asset = assetFor(release, platform)
      if (!asset) continue
      byPlatform[platform] = {
        url: asset.browser_download_url,
        version: versionOf(release),
        size: asset.size,
        publishedAt: release.published_at ?? '',
        prerelease: release.prerelease,
      }
      break
    }
  }
  return {
    latest: latestStable && {
      version: versionOf(latestStable),
      publishedAt: latestStable.published_at ?? '',
      url: latestStable.html_url,
    },
    byPlatform,
  }
}
