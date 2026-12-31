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
import { fetchReleases } from '../release/fetchReleases'
import { formatReleaseDate } from '../release/formatReleaseDate'
import { installerHref } from '../release/installerHref'
import { isOffered } from '../release/isOffered'
import { lacksLinux } from '../release/lacksLinux'
import {
  type Downloads,
  PLATFORMS,
  pickDownloads,
} from '../release/pickDownloads'

/**
 * The installers the hub has now; none when it can't be reached. The web
 * app's Install dialog asks it too.
 */
export async function latestDownloads(): Promise<Downloads> {
  try {
    return pickDownloads(await fetchReleases())
  } catch (error) {
    // biome-ignore lint/suspicious/noConsole: the one place a visitor's console helps
    console.warn('Church Hub: could not ask for the newest version', error)
    return { byPlatform: {} }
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
function showRows(
  { text }: ClientData,
  downloads: Downloads,
  choice: InstallerChoice | null,
) {
  for (const platform of PLATFORMS) {
    const row = document.querySelector<HTMLElement>(
      `[data-platform="${platform}"]`,
    )
    const installer = downloads.byPlatform[platform]
    if (!row) continue
    row.toggleAttribute('data-current', choice?.platform === platform)
    row.hidden = !isOffered(platform, downloads)
    if (!installer) continue
    const link = row.querySelector<HTMLAnchorElement>('[data-download]')
    const version = row.querySelector('[data-download-version]')
    if (link) link.href = installerHref(platform, installer)
    if (version) version.textContent = installerVersion(text, installer, lang())
  }
}

/** Under the list: how to open the Linux file, or that there is none. */
function showLinuxNotes(downloads: Downloads) {
  const none = lacksLinux(downloads)
  for (const note of document.querySelectorAll<HTMLElement>(
    '[data-linux-note]',
  )) {
    note.hidden = (note.dataset.linuxNote === 'none') !== none
  }
}

/** Each download menu's entries: their links and versions; the visitor's marked. */
function showMenuItems(
  { text }: ClientData,
  downloads: Downloads,
  choice: InstallerChoice | null,
) {
  for (const platform of PLATFORMS) {
    const installer = downloads.byPlatform[platform]
    for (const item of document.querySelectorAll<HTMLAnchorElement>(
      `[data-cta-menu-item="${platform}"]`,
    )) {
      item.toggleAttribute('data-current', choice?.platform === platform)
      item.hidden = !isOffered(platform, downloads)
      if (!installer) continue
      item.href = installerHref(platform, installer)
      const version = item.querySelector('[data-cta-menu-version]')
      if (version)
        version.textContent = installerVersion(text, installer, lang())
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
      link.href = installerHref(platform, installer)
      label.textContent = installerLabel(text, platform)
      meta.textContent = installerMeta(text, platform, installer, lang())
      if (shortLabel)
        shortLabel.textContent = installerShortLabel(text, platform)
      if (detail) detail.textContent = `${text.systems[platform].detail} · `
    } else if (link && label && meta) {
      // Also takes back a version the page was built with and the hub no longer has.
      link.href = '#download'
      label.textContent = text.cta.download
      // "Free for macOS, Windows and Linux" would deny the note that there is none.
      meta.textContent =
        choice?.note === 'linuxNone' ? '' : text.cta.metaDefault
      if (shortLabel) shortLabel.textContent = text.cta.download
      if (detail) detail.textContent = ''
    }
    if (!noteLine) continue
    noteLine.hidden = !note
    const noteText = noteLine.querySelector('[data-cta-note-text]')
    if (noteText) noteText.textContent = note
    if (alternative && choice?.note === 'macIntel' && intel) {
      alternative.href = installerHref('macos-x64', intel)
      alternative.hidden = false
    }
  }
}

function show(
  data: ClientData,
  downloads: Downloads,
  system: VisitorSystem | null,
) {
  const choice = chooseInstaller(system, downloads)
  showReleaseLines(downloads)
  showRows(data, downloads, choice)
  showLinuxNotes(downloads)
  showMenuItems(data, downloads, choice)
  showButtons(data, downloads, system, choice)
}

export async function setUpDownloads(data = readPageData()) {
  const system = await detectSystem()
  show(data, data.downloads, system)
  // Built with the release of that day: the hub may have a newer one.
  const downloads = await latestDownloads()
  if (downloads.latest) show(data, downloads, system)
}
