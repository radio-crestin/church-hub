#!/usr/bin/env bun
/** biome-ignore-all lint/suspicious/noConsole: CI check output */
/**
 * Fails when native code in a desktop bundle is built for another CPU than
 * the target: every executable and library (sidecar, FFmpeg, the MIDI
 * module, anything added later) must match. The Intel Mac build, made on an
 * Apple Silicon runner, once shipped an arm64 midi.node this way.
 *
 *   bun scripts/check-bundle-archs.ts <target triple> <file or folder>...
 *
 * Run by build-desktop.yml on what each build bundles, and by
 * scripts/release/buildMacosSigned.ts on the signed .app.
 */
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

import { nativeArchs } from '../src/utils/nativeArch'

export function filesUnder(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path]
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
}

/** "<file>: <archs>" for each native file not built for the triple's CPU. */
export function bundleArchMismatches(
  triple: string,
  paths: string[],
): string[] {
  const cpu = triple.split('-')[0]
  return paths.flatMap((path) =>
    filesUnder(path).flatMap((file) => {
      const archs = nativeArchs(file)
      if (!archs || (cpu && archs.includes(cpu))) return []
      return [`${relative(process.cwd(), file)}: ${archs.join(', ')}`]
    }),
  )
}

if (import.meta.main) {
  const [triple, ...paths] = process.argv.slice(2)
  if (!triple || paths.length === 0) {
    throw new Error(
      'Usage: bun scripts/check-bundle-archs.ts <target triple> <file or folder>...',
    )
  }
  const mismatches = bundleArchMismatches(triple, paths)
  if (mismatches.length > 0) {
    console.error(`Native code not built for ${triple}:`)
    for (const mismatch of mismatches) console.error(`  ${mismatch}`)
    process.exit(1)
  }
  console.log(`All native code in ${paths.join(', ')} is built for ${triple}.`)
}
