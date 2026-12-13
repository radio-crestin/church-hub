/**
 * Signs every Mach-O file among the bundle's resources (today the MIDI
 * module, resources/midi-native/midi.node) with the Developer ID, before
 * `tauri build` copies them in. Tauri signs the app and its externalBin
 * (sidecar, FFmpeg) but not resources, and notarization refuses unsigned
 * code anywhere in the bundle. The signature travels inside the file.
 */
import { execFileSync } from 'node:child_process'
import { closeSync, openSync, readdirSync, readSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { readTauriConfig } from './readTauriConfig'
import { TAURI_DIR } from '../mobile/run'

/** Thin 64-bit Mach-O (either byte order) and universal binaries. */
const MACH_O_MAGICS = [0xfeedfacf, 0xcffaedfe, 0xcafebabe, 0xbebafeca]

function isMachO(file: string): boolean {
  const fd = openSync(file, 'r')
  try {
    const head = Buffer.alloc(4)
    return (
      readSync(fd, head, 0, 4, 0) === 4 &&
      MACH_O_MAGICS.includes(head.readUInt32BE(0))
    )
  } finally {
    closeSync(fd)
  }
}

function filesUnder(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path]
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
}

export function signNestedCode(identity: string): string[] {
  const sources = Object.keys(readTauriConfig().bundle.resources)
  const code = sources
    .flatMap((source) => filesUnder(resolve(TAURI_DIR, source)))
    .filter(isMachO)
  for (const file of code) {
    execFileSync(
      'codesign',
      ['--force', '--timestamp', '--options', 'runtime', '-s', identity, file],
      { stdio: 'inherit', timeout: 120_000 },
    )
  }
  return code
}
