/**
 * Where a signed macOS build leaves its files, outside every checkout
 * (~/Library/Caches/church-hub-dev/macos-release/v<version>/), and the record of
 * what it was built from, which the publish step checks against the tag.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { userCacheDir } from '../worktree-common'

export type MacosBuildInfo = {
  version: string
  commit: string
  /** Uncommitted changes in the checkout it was built from. */
  dirty: boolean
  triples: string[]
  builtAt: string
}

/** A build signed but not notarized (--no-notarize) goes apart, never published. */
export function macosOutDir(version: string, notarized = true): string {
  const name = notarized ? `v${version}` : `v${version}-unnotarized`
  return join(userCacheDir(), 'macos-release', name)
}

export function writeMacosBuildInfo(info: MacosBuildInfo): void {
  writeFileSync(
    join(macosOutDir(info.version), 'build-info.json'),
    `${JSON.stringify(info, null, 2)}\n`,
  )
}

export function readMacosBuildInfo(version: string): MacosBuildInfo {
  const file = join(macosOutDir(version), 'build-info.json')
  if (!existsSync(file)) {
    throw new Error(
      `No signed macOS build of v${version} (${file}): run bun run release:macos:build first.`,
    )
  }
  return JSON.parse(readFileSync(file, 'utf8')) as MacosBuildInfo
}
