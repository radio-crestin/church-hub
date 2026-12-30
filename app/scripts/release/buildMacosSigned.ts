/** biome-ignore-all lint/suspicious/noConsole: release script output */
/**
 * Builds the macOS desktop app for both Macs a release ships (Intel, then
 * Apple Silicon), signed with Bringes' Developer ID, notarized and stapled,
 * with updater archives signed by the updater key. Runs on the release Mac
 * only, whose keys never reach the repo or CI (docs/macos-signing.md).
 *
 * Tauri signs the app and its external binaries with the Developer ID; a
 * codesign shim first on PATH gives the sidecar and FFmpeg their own
 * entitlements (app/tauri/entitlements/), which Tauri alone cannot.
 *
 * Each Mac's build is checked before it is kept: Gatekeeper's verdict on the
 * .app and the DMG, each executable's own entitlements, its native code all
 * built for that Mac's CPU, every `@rpath/` library it loads resolvable, the
 * updater signature against the app's pubkey, and the sidecar smoke run
 * from the signed bundle (this Mac's own build only: smokeSignedApp).
 * The files land in ~/Library/Caches/church-hub-dev/macos-release/v<version>/,
 * named as CI names its macOS assets; `release:macos:publish` puts them on
 * the release.
 *
 * Usage, from app/: bun run release:macos:build [-- --arch arm64|x64] [--no-notarize]
 * (SMOKE_PORT moves the smoke run off port 3098.) --no-notarize signs without
 * notarizing, for a Mac of our own: Gatekeeper calls it "Unnotarized
 * Developer ID", so it lands in v<version>-unnotarized/ and is never published.
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { cargoTargetDir } from './cargoTargetDir'
import { checkoutState } from './checkoutState'
import { macosOutDir, writeMacosBuildInfo } from './macosBuildInfo'
import {
  developerIdIdentity,
  macosSigningEnv,
  type NotaryKey,
  notaryKey,
} from './macosSigningEnv'
import {
  MACOS_TARGETS,
  type MacosTarget,
  macosAssetNames,
  macosBundleFiles,
} from './macosTargets'
import { notarizeAndStaple } from './notarizeAndStaple'
import { readTauriConfig } from './readTauriConfig'
import { releaseBuildEnv } from './releaseBuildEnv'
import { signNestedCode } from './signNestedCode'
import { verifyEntitlements } from './verifyEntitlements'
import { verifyMacosArtifacts } from './verifyMacosArtifacts'
import { verifyRpathLoads } from './verifyRpathLoads'
import { verifyUpdaterSignature } from './verifyUpdaterSignature'
import { bundleArchMismatches } from '../../apps/server/scripts/check-bundle-archs'
import { APP_DIR, run } from '../mobile/run'
import { requireProjectBun } from '../requireProjectBun'

const SERVER_DIR = join(APP_DIR, 'apps', 'server')
/** First on PATH while Tauri signs: gives the sidecar and FFmpeg their own entitlements. */
const CODESIGN_SHIM = join(import.meta.dir, 'codesign-shim')
/** The client and sidecar are built by this script, per target. */
const NO_BEFORE_BUILD = JSON.stringify({ build: { beforeBuildCommand: null } })

type Build = {
  version: string
  identity: string
  /** Null with --no-notarize. */
  notary: NotaryKey | null
  /** CI's build environment, for every step. */
  env: NodeJS.ProcessEnv
  /** The keys, for `tauri build` only: no install script or build step sees them. */
  signingEnv: ReturnType<typeof macosSigningEnv>
  outDir: string
}

function pickTargets(): MacosTarget[] {
  const index = process.argv.indexOf('--arch')
  if (index < 0) return MACOS_TARGETS
  const arch = process.argv[index + 1]
  const targets = MACOS_TARGETS.filter((target) => target.arch === arch)
  if (targets.length === 0) throw new Error('Usage: --arch arm64|x64')
  return targets
}

/**
 * The sidecar smoke run from the signed bundle, for this Mac's own CPU only.
 * An Apple Silicon Mac never starts the Intel build: that takes Rosetta,
 * which warns the person at this Mac about Church Hub and ends with macOS 27.
 * The Intel sidecar's smoke run is CI's, on an Intel Mac.
 */
function smokeSignedApp(target: MacosTarget, app: string, build: Build): void {
  if (target.arch !== process.arch) {
    console.log(
      `\nSkipping the smoke run of the ${target.triple} build: it is for the other kind of Mac. Its sidecar is started by CI (test.yml), on a Mac of that kind.`,
    )
    return
  }
  run(
    'bun',
    [`--cwd=${SERVER_DIR}`, 'scripts/smoke-compiled-sidecar.ts', '--app', app],
    build.env,
  )
}

function buildTarget(target: MacosTarget, build: Build): void {
  console.log(`\n=== ${target.triple} ===`)
  run(
    'bun',
    [`--cwd=${SERVER_DIR}`, 'scripts/compile.ts', target.triple],
    build.env,
  )
  console.log(`Signed resources: ${signNestedCode(build.identity).join(', ')}`)
  run(
    'bunx',
    [
      'tauri',
      'build',
      '--ci',
      '--target',
      target.triple,
      '--bundles',
      'app,dmg',
      '--config',
      NO_BEFORE_BUILD,
    ],
    {
      ...build.env,
      ...build.signingEnv,
      PATH: `${CODESIGN_SHIM}:${build.env.PATH ?? ''}`,
    },
  )

  const bundle = join(cargoTargetDir(), target.triple, 'release', 'bundle')
  const names = macosAssetNames(target, build.version)
  const files = macosBundleFiles(target, build.version)
  const app = join(bundle, files.app)
  const dmg = join(bundle, files.dmg)
  const updater = join(bundle, files.updater)
  if (build.notary) notarizeAndStaple(dmg, build.notary)
  verifyUpdaterSignature(
    updater,
    readFileSync(`${updater}.sig`, 'utf8'),
    readTauriConfig().plugins.updater.pubkey,
  )
  verifyMacosArtifacts(app, dmg, build.notary !== null)
  verifyEntitlements(app)
  const foreignCode = bundleArchMismatches(target.triple, [app])
  if (foreignCode.length > 0)
    throw new Error(`Not built for ${target.triple}: ${foreignCode.join('; ')}`)
  verifyRpathLoads(app)
  smokeSignedApp(target, app, build)

  copyFileSync(dmg, join(build.outDir, names.versionedDmg))
  copyFileSync(dmg, join(build.outDir, names.latestDmg))
  copyFileSync(dmg, join(build.outDir, names.dmg))
  copyFileSync(updater, join(build.outDir, names.updater))
  copyFileSync(`${updater}.sig`, join(build.outDir, names.updaterSignature))
}

requireProjectBun()
const version = readTauriConfig().version
const targets = pickTargets()
const { commit, dirty } = checkoutState()
const identity = developerIdIdentity()
const notary = process.argv.includes('--no-notarize') ? null : notaryKey()
const outDir = macosOutDir(version, notary !== null)
const build: Build = {
  version,
  identity,
  notary,
  env: releaseBuildEnv(),
  signingEnv: macosSigningEnv(identity, notary),
  outDir,
}

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })
run('bun', ['install', '--frozen-lockfile'], build.env)
run('bun', ['run', '--filter', 'client', 'build'], build.env)
run('bun', ['run', '--filter', 'server', 'bundle:song-libraries'], build.env)
for (const target of targets) buildTarget(target, build)
if (notary) {
  writeMacosBuildInfo({
    version,
    commit,
    dirty,
    triples: targets.map((target) => target.triple),
    builtAt: new Date().toISOString(),
  })
}
console.log(
  `\nSigned${notary ? ' and notarized' : ', not notarized,'} v${version} (${commit.slice(0, 9)}${dirty ? ', with uncommitted changes' : ''}): ${outDir}`,
)
