import type { PublishedFile, PublishedRelease } from './github/publishedRelease'

/** Kept whole: Latest and the two stable versions before it, and the newest pre-release. */
const WHOLE_STABLE = 3
/** Their "What's new" videos and pictures, for the versions people update from and to. */
const WITH_MEDIA = 10
/** Their notes. */
const WITH_NOTES = 30

const MEDIA = /^whats-new-(en|ro)\.(mp4|jpg)$/
const MANIFEST = 'latest.json'

export interface KeptVersion {
  release: PublishedRelease
  /** What the hub keeps of its files. */
  files: PublishedFile[]
  /** The published latest.json, of a version kept whole. */
  manifest: PublishedFile | null
}

/**
 * What the hub keeps of the app's versions (`versions`, newest first), in the
 * order it copies them: the one offered to everyone first, then the one being
 * tested, then the others. About 5 GB in all.
 */
export function keptVersions(latest: string, versions: PublishedRelease[]): KeptVersion[] {
  const isLatest = (release: PublishedRelease) => release.tag === latest
  const stable = versions.slice(versions.findIndex(isLatest)).filter((r) => !r.prerelease)
  const whole = new Set([
    ...stable.slice(0, WHOLE_STABLE),
    ...versions.filter((release) => release.prerelease).slice(0, 1),
  ])
  const urgency = (release: PublishedRelease) => {
    if (isLatest(release)) return 0
    if (!whole.has(release)) return 3
    return release.prerelease ? 1 : 2
  }
  return versions
    .map((release, place) => ({ release, place }))
    .filter(({ release, place }) => place < WITH_NOTES || whole.has(release))
    .sort((a, b) => urgency(a.release) - urgency(b.release) || a.place - b.place)
    .map(({ release, place }) => ({
      release,
      files: release.files.filter(({ name }) =>
        whole.has(release)
          ? name !== MANIFEST && !name.endsWith('.sig')
          : place < WITH_MEDIA && MEDIA.test(name)
      ),
      manifest: whole.has(release)
        ? (release.files.find(({ name }) => name === MANIFEST) ?? null)
        : null,
    }))
}
