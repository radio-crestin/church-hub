#!/usr/bin/env bun
/**
 * Signs one of the app's own macOS executables with its own entitlements
 * (app/tauri/entitlements/<binary>.plist), least privilege per binary:
 * FFmpeg the camera and microphone, the sidecar Bun's JIT. Ad hoc, as the
 * app is (macOS builds carry no Developer ID signature, so Tauri signs
 * nothing). Tauri can't give an external binary entitlements of its own: a
 * Developer ID build must sign them again with these after its bundling.
 *
 *   bun scripts/signMacBinary.ts <executable> <sidecar|ffmpeg>
 */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

export type MacBinary = 'sidecar' | 'ffmpeg'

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
  if (!executable || (binary !== 'sidecar' && binary !== 'ffmpeg')) {
    throw new Error(
      'usage: bun scripts/signMacBinary.ts <executable> <sidecar|ffmpeg>',
    )
  }
  signMacBinary(executable, binary)
  process.stdout.write(`Signed ${executable} with the ${binary} entitlements\n`)
}
