import { formatSize } from './formatSize'
import type { Download, Platform } from './pickDownloads'
import { fill } from '../i18n/fill'
import type { Strings } from '../i18n/strings'

/** The words of a download button, shared by the build and the browser. */
export type InstallerText = Pick<Strings, 'cta' | 'systems'>

/** "Download for macOS (Apple Silicon)". */
export function installerLabel(text: InstallerText, platform: Platform) {
  return fill(text.cta.downloadFor, { system: text.systems[platform].label })
}

/** "Download for macOS": the phone's shorter button. */
export function installerShortLabel(text: InstallerText, platform: Platform) {
  return fill(text.cta.downloadFor, { system: text.systems[platform].name })
}

/** "Version 0.1.102 · 59 MB · .dmg". */
export function installerMeta(
  text: InstallerText,
  platform: Platform,
  installer: Download,
  lang: string,
) {
  const values = {
    version: installer.version,
    format: text.systems[platform].format,
  }
  return installer.size
    ? fill(text.cta.metaSized, {
        ...values,
        size: formatSize(installer.size, lang),
      })
    : fill(text.cta.meta, values)
}

/** "v0.1.102 · 59 MB": a row of the download list. */
export function installerVersion(installer: Download, lang: string) {
  const size = installer.size ? ` · ${formatSize(installer.size, lang)}` : ''
  return `v${installer.version}${size}`
}
