import { passedFullTests } from './passedFullTests'

/**
 * The installers the landing page offers, picked from the hub's releases.
 * Runs at build time (baked into the page) and in the browser (asked
 * again), so it is plain data in, plain data out.
 */
export const PLATFORMS = [
  'macos-arm64',
  'macos-x64',
  'windows-x64',
  'windows-arm64',
  'linux-x64',
] as const
export type Platform = (typeof PLATFORMS)[number]

/** The hub's list of the app's versions (`/cdn/releases/index.json`). */
export interface HubReleases {
  /** The tag of the version offered to everyone. */
  latest: string | null
  /** Newest first. */
  releases: HubRelease[]
}

export interface HubRelease {
  /** `v0.1.119` */
  tag: string
  prerelease: boolean
  publishedAt: string
  /** The files the hub keeps: none for an older version. */
  files: { name: string; size: number }[]
}

export interface Download {
  /** Under RELEASES_URL: `v0.1.102/church-hub-macos-arm64-v-0.1.102.dmg` */
  file: string
  version: string
  publishedAt: string
  /** In bytes. */
  size: number
  /** From a pre-release: the page says it is a test version. */
  prerelease: boolean
}

export interface Downloads {
  /** The newest stable release: its version and date head the page. */
  latest?: { version: string; publishedAt: string }
  byPlatform: Partial<Record<Platform, Download>>
}

/** `church-hub-macos-arm64-v-0.1.102.dmg`: files are named by version. */
function installerOf(release: HubRelease, platform: Platform) {
  return release.files.find((file) =>
    file.name.startsWith(`church-hub-${platform}-v-`),
  )
}

/** The version offered to everyone (when there is one), the ones before it, then the pre-releases that passed their full tests. */
function byPreference({ latest, releases }: HubReleases) {
  const newest = releases.findIndex(({ tag }) => tag === latest)
  return [
    ...releases
      .slice(Math.max(newest, 0))
      .filter((release) => !release.prerelease),
    ...releases.filter(
      (release) => release.prerelease && passedFullTests(release),
    ),
  ]
}

const versionOf = (release: HubRelease) => release.tag.replace(/^v/, '')

/**
 * Each platform's installer from the version offered to everyone, else from
 * the newest one before it that has one, else from the newest pre-release
 * that has one and passed its full tests (Linux builds skipped some stable
 * releases). No installer at all rather than an untested one.
 */
export function pickDownloads(hub: HubReleases): Downloads {
  const candidates = byPreference(hub)
  const latest = hub.releases.find(({ tag }) => tag === hub.latest)
  const byPlatform: Downloads['byPlatform'] = {}
  for (const platform of PLATFORMS) {
    for (const release of candidates) {
      const file = installerOf(release, platform)
      if (!file) continue
      byPlatform[platform] = {
        file: `${release.tag}/${file.name}`,
        version: versionOf(release),
        size: file.size,
        publishedAt: release.publishedAt,
        prerelease: release.prerelease,
      }
      break
    }
  }
  return {
    latest: latest && {
      version: versionOf(latest),
      publishedAt: latest.publishedAt,
    },
    byPlatform,
  }
}
