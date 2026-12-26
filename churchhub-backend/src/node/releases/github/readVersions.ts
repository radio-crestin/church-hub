import { type GithubRelease, type PublishedRelease, publishedRelease } from './publishedRelease'
import { readGithub } from './readGithub'

const VERSION_TAG = /^v(\d+)\.(\d+)\.(\d+)$/

/** `v0.1.119` as a number to sort by. */
function rank(tag: string): number {
  const [, major, minor, patch] = tag.match(VERSION_TAG) ?? []
  return Number(major) * 1e8 + Number(minor) * 1e4 + Number(patch)
}

/**
 * The app's published versions, newest first, and the tag of the one marked
 * Latest. The repository's other releases (songs, PR demos) are left out.
 */
export async function readVersions(
  api: string
): Promise<{ latest: string; versions: PublishedRelease[] }> {
  const latest = await readGithub<GithubRelease>(`${api}/releases/latest`)
  if (!VERSION_TAG.test(latest.tag_name)) {
    throw new Error(`The release marked Latest is ${latest.tag_name}, not a version`)
  }
  // Newest first, one page; Latest too, however long ago it was made.
  const page = await readGithub<GithubRelease[]>(`${api}/releases?per_page=100`)
  const byTag = new Map([...page, latest].map((release) => [release.tag_name, release]))
  const versions = [...byTag.values()]
    .filter((release) => !release.draft && VERSION_TAG.test(release.tag_name))
    .sort((a, b) => rank(b.tag_name) - rank(a.tag_name))
  return { latest: latest.tag_name, versions: versions.map(publishedRelease) }
}
