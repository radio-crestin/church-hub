import type { ReleaseState } from './types'

/** The list of versions the app and the website read: `/cdn/releases/index.json`. */
export interface ReleaseIndex {
  /** The tag of the version offered to everyone, or null before the first copy. */
  latest: string | null
  /** Newest first, pre-releases too (marked): only `latest` is ever offered. */
  releases: Array<{
    tag: string
    prerelease: boolean
    publishedAt: string
    /** Markdown. */
    notes: string
    files: Array<{ name: string; size: number }>
  }>
}

export function releaseIndex(state: ReleaseState): ReleaseIndex {
  return {
    latest: state.latest,
    releases: state.releases.map(({ tag, prerelease, publishedAt, notes, files }) => ({
      tag,
      prerelease,
      publishedAt,
      notes,
      files: Object.entries(files).map(([name, { size }]) => ({ name, size })),
    })),
  }
}
