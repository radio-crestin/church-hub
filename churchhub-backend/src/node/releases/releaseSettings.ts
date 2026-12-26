const HUB_HOST = 'hub.radiocrestin.ro'
/** Where GitHub sends a release file's download. */
const GITHUB_FILES = 'https://release-assets.githubusercontent.com'
const REPO = 'radio-crestin/church-hub'

/**
 * What the hub copies and from where. Every request it makes for it, and
 * every redirect it follows, stays on `api`, `downloads`, `redirectsTo` and
 * the song site: the only addresses its network lets it reach.
 */
export interface ReleaseSettings {
  /** The repository's API: `https://api.github.com/repos/radio-crestin/church-hub`. */
  api: string
  /** Its releases' files: `<downloads>/<tag>/<name>`. */
  downloads: string
  /** The origins a file's download may be redirected to. */
  redirectsTo: string[]
  checkEveryMs: number
  songsEveryMs: number
  songSite: {
    /** cantaricrestine.ro's API. */
    api: string
    everyMs: number
    /** The least songs a whole site has: it had 31,410 in December 2026, and may drop some, not this many. */
    minSongs: number
  }
}

const seconds = (value: string | undefined, usual: number) => (Number(value) || usual) * 1000

/**
 * Read from the environment (README, "Releases"). Null on a backend that
 * isn't Church Hub's own hub: it copies nothing. RELEASES_SOURCE_URL stands
 * in for GitHub, the API and the downloads both (the tests').
 */
export function readReleaseSettings(
  env: Record<string, string | undefined>
): ReleaseSettings | null {
  const standIn = env.RELEASES_SOURCE_URL?.replace(/\/+$/, '')
  const isTheHub = URL.parse(env.PUBLIC_BASE_URL ?? '')?.hostname === HUB_HOST
  if (!standIn && !isTheHub) return null
  return {
    api: `${standIn ?? 'https://api.github.com'}/repos/${REPO}`,
    downloads: `${standIn ?? 'https://github.com'}/${REPO}/releases/download`,
    redirectsTo: [standIn ? new URL(standIn).origin : GITHUB_FILES],
    checkEveryMs: seconds(env.RELEASES_CHECK_SECONDS, 5 * 60),
    songsEveryMs: seconds(env.SONG_SOURCES_CHECK_SECONDS, 60 * 60),
    songSite: {
      api: env.CANTARI_CRESTINE_API_URL || 'https://www.cantaricrestine.ro/api.php',
      everyMs: seconds(env.CANTARI_CRESTINE_CHECK_SECONDS, 24 * 60 * 60),
      minSongs: Number(env.CANTARI_CRESTINE_MIN_SONGS) || 28_000,
    },
  }
}
