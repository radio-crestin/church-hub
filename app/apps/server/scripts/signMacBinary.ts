#!/usr/bin/env bun
/**
 * Signs one of the app's own macOS executables with its own entitlements
 * (app/tauri/entitlements/<binary>.plist), least privilege per binary:
 * FFmpeg the camera and microphone; the audio process the microphone; the
 * plug-in host the user's plug-ins (library validation off); the sidecar Bun's JIT, bun:ffi and the MIDI prebuild. Ad hoc, as the app is (no Developer ID, so Tauri signs
 * nothing), without the hardened runtime: the entitlements take effect only
 * once a Developer ID build signs with `--options runtime`, which ships them
 * differently (docs/macos-signing.md).
 *
 *   bun scripts/signMacBinary.ts <executable> <sidecar|ffmpeg|audio|plugin-host>
 */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const MAC_BINARIES = ['sidecar', 'ffmpeg', 'audio', 'plugin-host'] as const
export type MacBinary = (typeof MAC_BINARIES)[number]

const ENTITLEMENTS_DIR = join(
  import.meta.dir,
  '..',
  '..',
  '..',
  'tauri',
  'entitlements',
)

export function signMacBinary(executable: string, binary: MacBinary): void {
  const entitlements = join(ENTITLEMENTS_DIR, `${binary}.plist`)
  execFileSync(
    'codesign',
    ['--force', '--sign', '-', '--entitlements', entitlements, executable],
    { stdio: 'pipe', timeout: 60_000 },
  )
}

if (import.meta.main) {
  const [executable, binary] = process.argv.slice(2)
  if (!executable || !MAC_BINARIES.includes(binary as MacBinary)) {
    throw new Error(
      `usage: bun scripts/signMacBinary.ts <executable> <${MAC_BINARIES.join('|')}>`,
    )
  }
  signMacBinary(executable, binary as MacBinary)
  process.stdout.write(`Signed ${executable} with the ${binary} entitlements\n`)
}
