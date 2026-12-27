/** biome-ignore-all lint/suspicious/noConsole: release script output */
/**
 * Adds the Linux app to a release's latest.json, so installed AppImages update
 * themselves: CI builds and signs the AppImage, but its manifest names only
 * macOS and Windows. The signature is checked against the key the app trusts
 * first; a release without a Linux build (it is optional in CI) is left as it
 * is. `scripts/release.sh promote` runs it before the release becomes Latest.
 *
 * Usage, from app/: bun scripts/release/publishLinuxUpdater.ts v0.1.120 [--dry-run]
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { githubAssetName } from './macosTargets'
import type { LatestJson } from './patchLatestJson'
import { readTauriConfig } from './readTauriConfig'
import { RELEASE_REPO } from './releaseBuildEnv'
import { verifyUpdaterSignature } from './verifyUpdaterSignature'

/** What the updater looks for in an AppImage (`{os}-{arch}-{bundle type}`). */
const APPIMAGE_PLATFORM = 'linux-x86_64-appimage'

function gh(args: string[]): string {
  return execFileSync('gh', [...args, '--repo', RELEASE_REPO], {
    stdio: ['ignore', 'pipe', 'inherit'],
    timeout: 30 * 60_000,
  }).toString()
}

const tag = process.argv[2] ?? ''
const dryRun = process.argv.includes('--dry-run')
if (!/^v\d+\.\d+\.\d+/.test(tag))
  throw new Error('Usage: publishLinuxUpdater.ts v<x.y.z> [--dry-run]')

const { productName, plugins } = readTauriConfig()
const appImage = githubAssetName(
  `${productName}_${tag.slice(1)}_amd64.AppImage`,
)
const signatureFile = `${appImage}.sig`
const { assets } = JSON.parse(
  gh(['release', 'view', tag, '--json', 'assets']),
) as { assets: { name: string; url: string }[] }
const asset = assets.find(({ name }) => name === appImage)

if (!asset) {
  console.log(`${tag} has no ${appImage}: Linux gets no update from it.`)
} else {
  const dir = mkdtempSync(join(tmpdir(), 'linux-updater-'))
  try {
    const patterns = [appImage, signatureFile, 'latest.json']
    gh([
      'release',
      'download',
      tag,
      '--dir',
      dir,
      ...patterns.flatMap((name) => ['--pattern', name]),
    ])
    const signature = readFileSync(join(dir, signatureFile), 'utf8')
    verifyUpdaterSignature(
      join(dir, appImage),
      signature,
      plugins.updater.pubkey,
    )

    const file = join(dir, 'latest.json')
    const latest = JSON.parse(readFileSync(file, 'utf8')) as LatestJson
    latest.platforms[APPIMAGE_PLATFORM] = { url: asset.url, signature }
    writeFileSync(file, `${JSON.stringify(latest, null, 2)}\n`)
    if (!dryRun) gh(['release', 'upload', tag, file, '--clobber'])
    console.log(
      `${dryRun ? 'Dry run: would add' : 'Added'} ${APPIMAGE_PLATFORM} to ${tag}'s latest.json: ${asset.url}`,
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
