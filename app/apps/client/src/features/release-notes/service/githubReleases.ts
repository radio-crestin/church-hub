import { backOffGithub, isGithubBackingOff } from './githubBackoff'

const GITHUB_RELEASES_URL =
  'https://api.github.com/repos/radio-crestin/church-hub/releases'

export interface GithubRelease {
  tag_name: string
  body: string | null
  published_at: string
  draft: boolean
  prerelease: boolean
}

/**
 * Reads Church Hub's releases from GitHub: the list, or one by its `path`.
 * Throws when it can't, and until the limit of an earlier refusal resets.
 */
export async function readGithubReleases<T>(path = ''): Promise<T> {
  if (isGithubBackingOff()) throw new Error('GitHub rate limit not reset yet')
  const response = await fetch(`${GITHUB_RELEASES_URL}${path}`, {
    headers: { Accept: 'application/vnd.github.v3+json' },
  })

  if (response.status === 403 || response.status === 429) {
    backOffGithub(response)
  }
  if (!response.ok) {
    throw new Error(`Failed to fetch releases: ${response.statusText}`)
  }
  return response.json()
}
