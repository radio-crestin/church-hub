import {
  type GithubRelease,
  readGithubReleases,
} from '../../service/githubReleases'
import { readWrittenNotesBlock } from '../../service/writtenNotesBlock'
import type { WrittenNotes } from '../../types'

/**
 * A version's written notes from its GitHub release, a pre-release too: as
 * they are there now, also when they were corrected after the build. Null
 * for a release with none.
 */
export async function fetchReleaseNotes(
  version: string,
): Promise<WrittenNotes | null> {
  const release = await readGithubReleases<GithubRelease>(`/tags/v${version}`)
  return readWrittenNotesBlock(release.body ?? '')
}
