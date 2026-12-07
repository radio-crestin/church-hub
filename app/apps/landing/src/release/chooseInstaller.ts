import type { Downloads, Platform } from './pickDownloads'

export type Os = 'macos' | 'windows' | 'linux'
export type Arch = 'arm64' | 'x64' | 'unknown'

/** The visitor's computer, as far as the browser tells; a phone gets no installer. */
export type VisitorSystem = { os: 'phone' } | { os: Os; arch: Arch }

/**
 * What the visitor is told beside the button:
 * - `macIntel`: Safari and Firefox cannot tell Apple Silicon from Intel, so
 *   Apple Silicon is offered with a link to the Intel build;
 * - `windowsArm`: no ARM build yet; Windows 11 on ARM runs the x64 one;
 * - `linuxArm`: no build for this computer at all.
 */
export type InstallerNote = 'macIntel' | 'windowsArm' | 'linuxArm'

export interface InstallerChoice {
  /** The installer the button downloads; none when there is no build for it. */
  platform?: Platform
  note?: InstallerNote
}

/** The installer for the visitor's computer, from those the release has. */
export function chooseInstaller(
  system: VisitorSystem | null,
  byPlatform: Downloads['byPlatform'],
): InstallerChoice | null {
  if (!system || system.os === 'phone') return null
  const choice = pick(system.os, system.arch, byPlatform)
  if (choice.platform && !byPlatform[choice.platform]) return null
  return choice
}

function pick(
  os: Os,
  arch: Arch,
  byPlatform: Downloads['byPlatform'],
): InstallerChoice {
  switch (os) {
    case 'macos':
      if (arch === 'x64') return { platform: 'macos-x64' }
      if (arch === 'arm64') return { platform: 'macos-arm64' }
      return { platform: 'macos-arm64', note: 'macIntel' }
    case 'windows':
      if (arch !== 'arm64') return { platform: 'windows-x64' }
      if (byPlatform['windows-arm64']) return { platform: 'windows-arm64' }
      return { platform: 'windows-x64', note: 'windowsArm' }
    case 'linux':
      if (arch === 'arm64') return { note: 'linuxArm' }
      return { platform: 'linux-x64' }
  }
}
