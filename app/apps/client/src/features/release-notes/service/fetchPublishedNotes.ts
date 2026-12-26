import { parseReleaseBody } from './parseReleaseBody'
import { readHubReleases } from './readHubReleases'
import type { VersionNotes } from '../types'

/**
 * The notes of the published versions, as they are on the hub now: also of
 * those newer than this build. Throws when the hub can't be read, so the
 * caller can fall back to the bundled ones.
 */
export async function fetchPublishedNotes(): Promise<VersionNotes[]> {
  const { releases } = await readHubReleases()
  return releases
    .filter((release) => !release.prerelease)
    .map(({ tag, publishedAt, notes }) =>
      parseReleaseBody(tag, publishedAt, notes),
    )
}
