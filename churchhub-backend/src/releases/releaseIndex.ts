import type { ReleaseState } from './types'

/** What the lists of versions share: `latest` is the only one ever offered as an update. */
interface ReleaseList<Release> {
  /** The tag of the version offered to everyone, or null before the first copy. */
  latest: string | null
  /** Newest first, pre-releases too (marked). */
  releases: Array<{ tag: string; prerelease: boolean; publishedAt: string } & Release>
}

/** `/cdn/releases/index.json`: each version's files, small enough for a web page. */
export type ReleaseIndex = ReleaseList<{ files: Array<{ name: string; size: number }> }>

/** `/cdn/releases/notes.json`: each version's notes (Markdown), for the app. */
export type ReleaseNotes = ReleaseList<{ notes: string }>

export function releaseIndex({ latest, releases }: ReleaseState): ReleaseIndex {
  return {
    latest,
    releases: releases.map(({ tag, prerelease, publishedAt, files }) => ({
      tag,
      prerelease,
      publishedAt,
      files: Object.entries(files).map(([name, { size }]) => ({ name, size })),
    })),
  }
}

export function releaseNotes({ latest, releases }: ReleaseState): ReleaseNotes {
  return {
    latest,
    releases: releases.map(({ tag, prerelease, publishedAt, notes }) => ({
      tag,
      prerelease,
      publishedAt,
      notes,
    })),
  }
}
