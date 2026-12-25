import { type GithubRelease, readGithubReleases } from './githubReleases'
import { parseReleaseBody } from './parseReleaseBody'
import type { VersionNotes } from '../types'

/**
 * Fetches published releases from GitHub and parses their bodies into
 * structured notes. Used to augment the bundled (offline) changelog with any
 * versions released after the current build. Throws on network/HTTP failure so
 * the caller can fall back to the bundled baseline.
 */
export async function fetchGithubReleaseNotes(): Promise<VersionNotes[]> {
  const releases = await readGithubReleases<GithubRelease[]>()

  return releases
    .filter((r) => !r.draft && !r.prerelease)
    .map((r) => parseReleaseBody(r.tag_name, r.published_at, r.body || ''))
}
