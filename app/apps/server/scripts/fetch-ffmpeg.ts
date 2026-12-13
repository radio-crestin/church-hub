#!/usr/bin/env bun
/**
 * Puts the pinned FFmpeg (ffmpeg-builds.ts) of a target where Tauri bundles
 * it and where dev and e2e servers run it:
 * app/tauri/bin/church-hub-ffmpeg-<triple>[.exe]. Each archive is
 * downloaded once per machine into the user's cache and checked against its
 * sha256 before anything is taken out of it.
 *
 *   bun scripts/fetch-ffmpeg.ts [target triple] [--strict]
 *
 * Runs on `bun install` (postinstall) and before each sidecar compile
 * (compile.ts, --strict). A failure stops CI and --strict runs; elsewhere it
 * only warns, so an install offline still works (streaming then says
 * FFmpeg is missing).
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync,
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
} from 'node:fs'
import { join } from 'node:path'

import { fetchWithRetry } from './fetchWithRetry'
import { FFMPEG_BUILDS, type FfmpegBuild } from './ffmpeg-builds'
import { userCacheDir } from '../../../scripts/worktree-common'
import { ffmpegBinFile } from '../src/service/livestream/stream-engine/ffmpeg/ffmpegBinFile'
import { hostTargetTriple } from '../src/service/livestream/stream-engine/ffmpeg/hostTargetTriple'

const TAURI_DIR = join(import.meta.dir, '..', '..', '..', 'tauri')
const BIN_DIR = join(TAURI_DIR, 'bin')
const ENTITLEMENTS = join(TAURI_DIR, 'ffmpeg-entitlements.plist')
const DOWNLOAD_TIMEOUT_MS = 15 * 60_000
/**
 * Windows' own bsdtar, by its path: a Git Bash PATH finds GNU tar first,
 * which reads no zip and takes `C:` for a remote host.
 */
const TAR =
  process.platform === 'win32'
    ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    : 'tar'

async function sha256Of(path: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

/**
 * The executable in the cache (`<cache>/ffmpeg/<archive sha256>/`): when it
 * is not there yet, the archive is downloaded, checked, and the executable
 * taken out with `tar`, which reads zip and tar.xz alike (bsdtar on macOS and
 * Windows 10+; Linux only ever extracts its tar.xz).
 */
async function cachedExecutable(build: FfmpegBuild): Promise<string> {
  const dir = join(userCacheDir(), 'ffmpeg', build.sha256)
  const executable = join(dir, build.member.split('/').at(-1) as string)
  if (existsSync(executable)) return executable
  mkdirSync(join(userCacheDir(), 'ffmpeg'), { recursive: true })
  const staging = mkdtempSync(join(userCacheDir(), 'ffmpeg', '.download-'))
  try {
    process.stdout.write(`Downloading ${build.url}\n`)
    const response = await fetchWithRetry(build.url, DOWNLOAD_TIMEOUT_MS)
    if (!response.ok) throw new Error(`${response.status} from ${build.url}`)
    const archive = join(staging, build.url.split('/').at(-1) as string)
    await Bun.write(archive, response)
    const sha256 = await sha256Of(archive)
    if (sha256 !== build.sha256) {
      throw new Error(
        `${build.url}: sha256 ${sha256}, expected ${build.sha256}`,
      )
    }
    execFileSync(TAR, ['-xf', archive, '-C', staging, build.member], {
      stdio: 'pipe',
      timeout: 300_000,
    })
    mkdirSync(dir, { recursive: true })
    renameSync(join(staging, build.member), executable)
    chmodSync(executable, 0o755)
    return executable
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

/**
 * The macOS build comes signed by its builder with the hardened runtime and
 * no entitlements, under which macOS refuses it the camera and microphone.
 * Signed again ad hoc, as the app and the sidecar are (no Developer ID
 * today), with its own entitlements only (camera, microphone). A Developer
 * ID build must sign it again with them: Tauri would give every external
 * binary the app's entitlements.
 */
function signForCapture(executable: string): void {
  execFileSync(
    'codesign',
    ['--force', '--sign', '-', '--entitlements', ENTITLEMENTS, executable],
    { stdio: 'pipe', timeout: 60_000 },
  )
}

/**
 * Prepared (copied, made executable, signed) in a staging folder, then
 * moved in only when it differs: a dev or e2e server may be running the
 * one in place, which Linux and Windows refuse to overwrite.
 */
async function fetchFfmpeg(triple: string): Promise<string> {
  const build = FFMPEG_BUILDS[triple]
  if (!build) throw new Error(`No FFmpeg build pinned for ${triple}`)
  const executable = await cachedExecutable(build)
  const name = ffmpegBinFile(triple)
  const out = join(BIN_DIR, name)
  const stagingDir = join(BIN_DIR, '.staging')
  const staged = join(stagingDir, name)
  mkdirSync(stagingDir, { recursive: true })
  try {
    copyFileSync(executable, staged)
    chmodSync(staged, 0o755)
    if (triple.endsWith('apple-darwin') && process.platform === 'darwin') {
      signForCapture(staged)
    }
    const unchanged =
      existsSync(out) && (await sha256Of(out)) === (await sha256Of(staged))
    if (!unchanged) renameSync(staged, out)
  } finally {
    rmSync(stagingDir, { recursive: true, force: true })
  }
  return out
}

const args = process.argv.slice(2)
const strict = args.includes('--strict') || !!process.env.CI
const target = args.find((arg) => !arg.startsWith('--'))

try {
  const triple = target ?? hostTargetTriple()
  const out = await fetchFfmpeg(triple)
  process.stdout.write(`FFmpeg for ${triple}: ${out}\n`)
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  process.stderr.write(`FFmpeg not fetched: ${message}\n`)
  if (strict) process.exit(1)
}
