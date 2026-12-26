import { readHubReleases } from '../../service/readHubReleases'
import { readWrittenNotesBlock } from '../../service/writtenNotesBlock'
import type { WrittenNotes } from '../../types'

/**
 * A version's written notes from the hub, a pre-release too: as they are
 * there now, also when they were corrected after the build. Null for a
 * version with none.
 */
export async function fetchReleaseNotes(
  version: string,
): Promise<WrittenNotes | null> {
  const { releases } = await readHubReleases()
  const release = releases.find(({ tag }) => tag === `v${version}`)
  return release ? readWrittenNotesBlock(release.notes) : null
}
