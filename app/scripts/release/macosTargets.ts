import { join } from 'node:path'

import { readTauriConfig } from './readTauriConfig'

/**
 * The two Macs a release ships (as .github/workflows/build-desktop.yml
 * builds them) and the names CI gives their files on the GitHub release.
 * The host's own target comes last, so a build leaves app/tauri/bin and the
 * MIDI module as a native build expects them.
 */
export type MacosTarget = {
  /** Rust target triple, as `tauri build --target` takes it. */
  triple: string
  /** `--arch` on the command line, and the versioned DMG's name. */
  arch: 'arm64' | 'x64'
  /** The arch in Tauri's own file names (<productName>_<version>_<arch>.dmg). */
  tauriArch: 'aarch64' | 'x64'
  /** Its entry in latest.json's platforms. */
  updaterPlatform: 'darwin-aarch64' | 'darwin-x86_64'
}

export const MACOS_TARGETS: MacosTarget[] = [
  {
    triple: 'x86_64-apple-darwin',
    arch: 'x64',
    tauriArch: 'x64',
    updaterPlatform: 'darwin-x86_64',
  },
  {
    triple: 'aarch64-apple-darwin',
    arch: 'arm64',
    tauriArch: 'aarch64',
    updaterPlatform: 'darwin-aarch64',
  },
]

/** Tauri's own files for one Mac, relative to its bundle folder. */
export function macosBundleFiles(target: MacosTarget, version: string) {
  const { productName } = readTauriConfig()
  return {
    app: join('macos', `${productName}.app`),
    updater: join('macos', `${productName}.app.tar.gz`),
    dmg: join('dmg', `${productName}_${version}_${target.tauriArch}.dmg`),
  }
}

/**
 * A file's name once uploaded to a GitHub release: GitHub turns anything but
 * letters, digits, `_`, `-` and `.` into a dot (the product name's space),
 * as tauri-action's ghAssetName expects.
 */
export function githubAssetName(fileName: string) {
  return fileName.replace(/[^a-zA-Z0-9_.-]/g, '.').replace(/\.\.+/g, '.')
}

/**
 * The release assets of one Mac, named as CI names them. `latestDmg` has no
 * version, so /releases/latest/download/<name> (the README's download links)
 * always serves the newest installer.
 */
export function macosAssetNames(target: MacosTarget, version: string) {
  const tauriBase = githubAssetName(
    `${readTauriConfig().productName}_${version}_${target.tauriArch}`,
  )
  return {
    versionedDmg: `church-hub-macos-${target.arch}-v-${version}.dmg`,
    latestDmg: `church-hub-macos-${target.arch}.dmg`,
    dmg: `${tauriBase}.dmg`,
    updater: `${tauriBase}.app.tar.gz`,
    updaterSignature: `${tauriBase}.app.tar.gz.sig`,
  }
}
