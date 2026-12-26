/** A file a release has, by GitHub's own SHA-256 of it. */
export interface PublishedFile {
  name: string
  size: number
  sha256: string
}

export interface PublishedRelease {
  tag: string
  prerelease: boolean
  publishedAt: string
  notes: string
  files: PublishedFile[]
}

/** A release in GitHub's API, the fields used here. */
export interface GithubRelease {
  tag_name: string
  draft: boolean
  prerelease: boolean
  published_at: string | null
  body: string | null
  assets: Array<{
    name: string
    size: number
    state: string
    digest?: string | null
    updated_at: string
  }>
}

/** The largest file Cloudflare caches; an installer is under 300 MB. */
const MAX_FILE_BYTES = 512 * 1024 * 1024
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const DIGEST = /^sha256:([0-9a-f]{64})$/

/**
 * A release as the hub reads it. A file still being uploaded, with no
 * SHA-256 to check it against, too large or oddly named is left out.
 */
export function publishedRelease(release: GithubRelease): PublishedRelease {
  return {
    tag: release.tag_name,
    prerelease: release.prerelease,
    publishedAt: release.published_at ?? '',
    notes: release.body ?? '',
    files: release.assets.flatMap(({ name, size, state, digest }) => {
      const sha256 = digest?.match(DIGEST)?.[1]
      const isWhole = state === 'uploaded' && size > 0 && size <= MAX_FILE_BYTES
      if (!sha256 || !isWhole || !FILE_NAME.test(name)) return []
      return [{ name, size, sha256 }]
    }),
  }
}
