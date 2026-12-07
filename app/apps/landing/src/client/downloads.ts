import type { VisitorPlatform } from './detectPlatform'
import { fill } from '../i18n/fill'
import { fetchLatestRelease } from '../release/fetchReleases'
import { formatReleaseDate } from '../release/formatReleaseDate'
import {
  type Downloads,
  PLATFORMS,
  pickDownloads,
} from '../release/pickDownloads'

const CACHE_KEY = 'church-hub-landing-downloads'
/** GitHub allows 60 unauthenticated calls an hour per address: ask once. */
const CACHE_MS = 60 * 60 * 1000

interface CachedDownloads {
  savedAt: number
  downloads: Downloads
}

function readCache(): Downloads | null {
  try {
    const cached: CachedDownloads = JSON.parse(
      localStorage.getItem(CACHE_KEY) ?? 'null',
    )
    return cached && Date.now() - cached.savedAt < CACHE_MS
      ? cached.downloads
      : null
  } catch {
    return null
  }
}

function writeCache(downloads: Downloads) {
  const cached: CachedDownloads = { savedAt: Date.now(), downloads }
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cached))
  } catch {
    // Private mode: the next visit asks GitHub again.
  }
}

/**
 * The page as built has the release of its build; GitHub may have a newer
 * one. Only the latest stable release is asked for: an installer it lacks
 * keeps the build's link.
 */
async function latestDownloads(): Promise<Downloads> {
  const cached = readCache()
  if (cached) return cached
  // A failure is remembered too, so GitHub is asked at most once an hour;
  // the links of the build still work, only a newer release is missed.
  const downloads: Downloads = await fetchLatestRelease().then(
    (release) => pickDownloads([release]),
    (error) => {
      // biome-ignore lint/suspicious/noConsole: the one place a visitor's console helps
      console.warn(
        'Church Hub: could not check GitHub for a newer release',
        error,
      )
      return { byPlatform: {} }
    },
  )
  writeCache(downloads)
  return downloads
}

function showRelease(downloads: Downloads) {
  const latest = downloads.latest
  if (!latest) return
  const date = formatReleaseDate(
    latest.publishedAt,
    document.documentElement.lang,
  )
  for (const line of document.querySelectorAll<HTMLElement>(
    '[data-release-line]',
  )) {
    if (!line.dataset.template) continue
    line.textContent = fill(line.dataset.template, {
      version: latest.version,
      date,
    })
  }
  for (const platform of PLATFORMS) {
    const installer = downloads.byPlatform[platform]
    const link = document.querySelector<HTMLAnchorElement>(
      `[data-download="${platform}"]`,
    )
    if (!installer || !link) continue
    link.href = installer.url
    if (link.dataset.label) link.textContent = link.dataset.label
    const version = link
      .closest('[data-platform]')
      ?.querySelector('[data-download-version]')
    if (version) version.textContent = ` · v${installer.version}`
  }
}

/** The visitor's row is marked, and the hero button downloads its installer. */
function markVisitorPlatform(platform: VisitorPlatform | null) {
  if (platform === 'phone') {
    document.querySelector('[data-phone-note]')?.removeAttribute('hidden')
    return
  }
  if (!platform) return
  const row = document.querySelector<HTMLElement>(
    `[data-platform="${platform}"]`,
  )
  const link = row?.querySelector<HTMLAnchorElement>('[data-download]')
  if (!row || !link) return
  row.setAttribute('data-current', '')
  row.querySelector('[data-your-system]')?.removeAttribute('hidden')
  const hero = document.querySelector<HTMLAnchorElement>('[data-hero-download]')
  const label = hero?.querySelector('[data-hero-download-label]')
  if (!hero || !label || !hero.dataset.template) return
  hero.href = link.href
  label.textContent = fill(hero.dataset.template, {
    os: link.dataset.osName ?? '',
  })
}

export async function setUpDownloads(
  platform: Promise<VisitorPlatform | null>,
) {
  const visitor = await platform
  markVisitorPlatform(visitor)
  showRelease(await latestDownloads())
  markVisitorPlatform(visitor)
}
