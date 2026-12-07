import type { GitHubRelease } from './pickDownloads'
import { GITHUB_REPO } from '../site'

const API = `https://api.github.com/repos/${GITHUB_REPO}/releases`
/** Media and PR-build releases crowd the list: a few pages reach every platform. */
const MAX_PAGES = 5

async function getJson<T>(url: string, token?: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  return response.json()
}

/** The newest stable release: one small call, what the browser asks. */
export function fetchLatestRelease(): Promise<GitHubRelease> {
  return getJson(`${API}/latest`)
}

/** Recent releases, newest first, enough for the build to find every installer. */
export async function fetchReleases(token?: string): Promise<GitHubRelease[]> {
  const releases: GitHubRelease[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const batch = await getJson<GitHubRelease[]>(
      `${API}?per_page=100&page=${page}`,
      token,
    )
    releases.push(...batch)
    if (batch.length < 100) break
  }
  return releases
}
