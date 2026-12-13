import { cachedFetch } from './cachedFetch'
import { detectSystem } from './detectSystem'
import { readPageData } from './pageData'
import { fill } from '../i18n/fill'
import type { ClientData } from '../pages/clientData'
import {
  chooseInstaller,
  type InstallerChoice,
  type VisitorSystem,
} from '../release/chooseInstaller'
import {
  installerLabel,
  installerMeta,
  installerShortLabel,
  installerVersion,
} from '../release/describeInstaller'
import { fetchLatestRelease } from '../release/fetchReleases'
import { formatReleaseDate } from '../release/formatReleaseDate'
import { installerHref } from '../release/installerHref'
import {
  type Downloads,
  PLATFORMS,
  pickDownloads,
} from '../release/pickDownloads'

/**
 * The page as built has the release of its build; GitHub may have a newer
 * one. Only the latest stable release is asked for: an installer it lacks
 * keeps the build's link. The web app's Install dialog asks it too.
 */
export function latestDownloads(): Promise<Downloads> {
  return cachedFetch<Downloads>(
    'church-hub-landing-downloads',
    async () => pickDownloads([await fetchLatestRelease()]),
    { byPlatform: {} },
  )
}

function merge(build: Downloads, latest: Downloads): Downloads {
  return {
    latest: latest.latest ?? build.latest,
    byPlatform: { ...build.byPlatform, ...latest.byPlatform },
  }
}

const lang = () => document.documentElement.lang

function showReleaseLines(downloads: Downloads) {
  const latest = downloads.latest
  if (!latest) return
  const date = formatReleaseDate(latest.publishedAt, lang())
  for (const line of document.querySelectorAll<HTMLElement>(
    '[data-release-line]',
  )) {
    if (!line.dataset.template) continue
    line.textContent = fill(line.dataset.template, {
      version: latest.version,
      date,
    })
  }
}

/** Each system's row: its link, version and size; the visitor's row marked. */
function showRows(downloads: Downloads, choice: InstallerChoice | null) {
  for (const platform of PLATFORMS) {
    const row = document.querySelector<HTMLElement>(
      `[data-platform="${platform}"]`,
    )
    const installer = downloads.byPlatform[platform]
    if (!row) continue
    row.toggleAttribute('data-current', choice?.platform === platform)
    if (!installer) continue
    row.hidden = false
    const link = row.querySelector<HTMLAnchorElement>('[data-download]')
    const version = row.querySelector('[data-download-version]')
    if (link) {
      link.href = installerHref(installer)
      if (link.dataset.label) link.textContent = link.dataset.label
    }
    if (version) version.textContent = installerVersion(installer, lang())
  }
}

/** Each download menu's entries: their links and versions; the visitor's marked. */
function showMenuItems(downloads: Downloads, choice: InstallerChoice | null) {
  for (const platform of PLATFORMS) {
    const installer = downloads.byPlatform[platform]
    for (const item of document.querySelectorAll<HTMLAnchorElement>(
      `[data-cta-menu-item="${platform}"]`,
    )) {
      item.toggleAttribute('data-current', choice?.platform === platform)
      if (!installer) continue
      item.hidden = false
      item.href = installerHref(installer)
      const version = item.querySelector('[data-cta-menu-version]')
      const test = item.querySelector<HTMLElement>('[data-cta-menu-test]')
      if (version) version.textContent = installerVersion(installer, lang())
      if (test) test.hidden = !installer.prerelease
    }
  }
}

function noteFor(
  { text }: ClientData,
  system: VisitorSystem | null,
  choice: InstallerChoice | null,
) {
  if (system?.os === 'phone') return text.cta.notes.phone
  return choice?.note ? text.cta.notes[choice.note] : ''
}

/** Every download button points at the visitor's installer and says which. */
function showButtons(
  data: ClientData,
  downloads: Downloads,
  system: VisitorSystem | null,
  choice: InstallerChoice | null,
) {
  const { text } = data
  const platform = choice?.platform
  const installer = platform && downloads.byPlatform[platform]
  const intel = downloads.byPlatform['macos-x64']
  const note = noteFor(data, system, choice)
  for (const cta of document.querySelectorAll<HTMLElement>('[data-cta]')) {
    const link = cta.querySelector<HTMLAnchorElement>('[data-cta-link]')
    const label = cta.querySelector('[data-cta-label]')
    const shortLabel = cta.querySelector('[data-cta-label-short]')
    const detail = cta.querySelector('[data-cta-detail]')
    const meta = cta.querySelector('[data-cta-meta]')
    const noteLine = cta.querySelector<HTMLElement>('[data-cta-note]')
    const alternative = cta.querySelector<HTMLAnchorElement>('[data-cta-alt]')
    if (link && label && meta && platform && installer) {
      link.href = installerHref(installer)
      label.textContent = installerLabel(text, platform)
      meta.textContent = installerMeta(text, platform, installer, lang())
      if (shortLabel)
        shortLabel.textContent = installerShortLabel(text, platform)
      if (detail) detail.textContent = `${text.systems[platform].detail} · `
    }
    if (!noteLine) continue
    noteLine.hidden = !note
    const noteText = noteLine.querySelector('[data-cta-note-text]')
    if (noteText) noteText.textContent = note
    if (alternative && choice?.note === 'macIntel' && intel) {
      alternative.href = installerHref(intel)
      alternative.hidden = false
    }
  }
}

function show(
  data: ClientData,
  downloads: Downloads,
  system: VisitorSystem | null,
) {
  const choice = chooseInstaller(system, downloads.byPlatform)
  showReleaseLines(downloads)
  showRows(downloads, choice)
  showMenuItems(downloads, choice)
  showButtons(data, downloads, system, choice)
}

export async function setUpDownloads(data = readPageData()) {
  const system = await detectSystem()
  show(data, data.downloads, system)
  show(data, merge(data.downloads, await latestDownloads()), system)
}
