/** biome-ignore-all lint/suspicious/noConsole: release script output */
/**
 * Replaces CI's unsigned macOS assets on a release with the signed build
 * (release:macos:build) and points latest.json's Mac entries at their
 * signatures. Run once CI has published the release as a pre-release (it
 * has latest.json then) and before `scripts/release.sh promote`; a Latest
 * release is refused. The build must be of the tag's commit, with no
 * uncommitted changes.
 *
 * Usage, from app/: bun run release:macos:publish -- v0.1.108 [--dry-run]
 * --dry-run prints what it would upload and the new latest.json, and
 * changes nothing on GitHub.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { tagCommit } from './checkoutState'
import { macosOutDir, readMacosBuildInfo } from './macosBuildInfo'
import { MACOS_TARGETS, macosAssetNames } from './macosTargets'
import { type LatestJson, patchLatestJson } from './patchLatestJson'
import { RELEASE_REPO } from './releaseBuildEnv'

type Release = {
  isDraft: boolean
  isPrerelease: boolean
  assets: { name: string }[]
}

function gh(args: string[]): string {
  return execFileSync('gh', [...args, '--repo', RELEASE_REPO], {
    stdio: ['ignore', 'pipe', 'inherit'],
    timeout: 30 * 60_000,
  }).toString()
}

function checkBuildMatchesTag(tag: string, version: string): void {
  const info = readMacosBuildInfo(version)
  if (info.dirty)
    throw new Error('The build had uncommitted changes: build it again.')
  const commit = tagCommit(tag)
  if (info.commit !== commit) {
    throw new Error(
      `The build is of ${info.commit.slice(0, 9)}, ${tag} is ${commit.slice(0, 9)}: build the tag.`,
    )
  }
  const missing = MACOS_TARGETS.filter(
    ({ triple }) => !info.triples.includes(triple),
  )
  if (missing.length > 0) {
    throw new Error(
      `The build has no ${missing.map(({ arch }) => arch).join(', ')}: build both Macs.`,
    )
  }
}

function checkReleaseTakesAssets(tag: string): Release {
  const release = JSON.parse(
    gh(['release', 'view', tag, '--json', 'isDraft,isPrerelease,assets']),
  ) as Release
  if (!release.isDraft && !release.isPrerelease)
    throw new Error(`${tag} is Latest: churches may be downloading it.`)
  if (!release.assets.some(({ name }) => name === 'latest.json'))
    throw new Error(`${tag} has no latest.json yet: wait for CI to finish.`)
  return release
}

/** CI's latest.json (kept in ci/), patched, as <out>/latest.json. */
function signedLatestJson(tag: string, version: string): string {
  const outDir = macosOutDir(version)
  const ciDir = join(outDir, 'ci')
  gh([
    'release',
    'download',
    tag,
    '--pattern',
    'latest.json',
    '--dir',
    ciDir,
    '--clobber',
  ])
  const ciLatest = JSON.parse(
    readFileSync(join(ciDir, 'latest.json'), 'utf8'),
  ) as LatestJson
  const latest = patchLatestJson(
    ciLatest,
    MACOS_TARGETS.map((target) => {
      const names = macosAssetNames(target, version)
      return {
        platform: target.updaterPlatform,
        assetName: names.updater,
        signature: readFileSync(join(outDir, names.updaterSignature), 'utf8'),
      }
    }),
  )
  const file = join(outDir, 'latest.json')
  writeFileSync(file, `${JSON.stringify(latest, null, 2)}\n`)
  return file
}

/** latest.json as GitHub now serves it must be the one uploaded. */
function checkUploadedLatestJson(tag: string, latestFile: string): void {
  const served = gh([
    'release',
    'download',
    tag,
    '--pattern',
    'latest.json',
    '--output',
    '-',
  ])
  if (served.trim() !== readFileSync(latestFile, 'utf8').trim())
    throw new Error(`${tag}'s latest.json is not the one just uploaded`)
}

const tag = process.argv[2] ?? ''
const dryRun = process.argv.includes('--dry-run')
if (!/^v\d+\.\d+\.\d+/.test(tag))
  throw new Error('Usage: release:macos:publish -- v<x.y.z> [--dry-run]')
const version = tag.slice(1)

checkBuildMatchesTag(tag, version)
const release = checkReleaseTakesAssets(tag)
const latestFile = signedLatestJson(tag, version)
const outDir = macosOutDir(version)
const assets = MACOS_TARGETS.flatMap((target) =>
  Object.values(macosAssetNames(target, version)),
)

console.log(`${dryRun ? 'Would upload' : 'Uploading'} to ${tag}:`)
for (const name of assets) {
  const replaces = release.assets.some((asset) => asset.name === name)
  const size = statSync(join(outDir, name)).size
  console.log(`  ${replaces ? 'replace' : 'add    '} ${name} (${size} bytes)`)
}
console.log(`  replace latest.json, from ${latestFile}:`)
const { notes, ...latestShown } = JSON.parse(readFileSync(latestFile, 'utf8'))
console.log(
  JSON.stringify(
    {
      ...latestShown,
      notes: `(${String(notes).length} characters, as CI wrote them)`,
    },
    null,
    2,
  ),
)

if (dryRun) {
  console.log('\nDry run: nothing was uploaded.')
} else {
  gh([
    'release',
    'upload',
    tag,
    ...assets.map((name) => join(outDir, name)),
    latestFile,
    '--clobber',
  ])
  checkUploadedLatestJson(tag, latestFile)
  console.log(
    `\nThe signed macOS assets are on ${tag}, and latest.json points at them.`,
  )
}
