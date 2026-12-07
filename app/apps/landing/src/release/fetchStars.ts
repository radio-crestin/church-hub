import { GITHUB_REPO } from '../site'

/** The repository's star count, from GitHub's API. */
export async function fetchStars(): Promise<number> {
  const response = await fetch(`https://api.github.com/repos/${GITHUB_REPO}`, {
    headers: { Accept: 'application/vnd.github+json' },
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const repo: { stargazers_count?: unknown } = await response.json()
  if (typeof repo.stargazers_count !== 'number') {
    throw new Error('no stargazers_count')
  }
  return repo.stargazers_count
}
