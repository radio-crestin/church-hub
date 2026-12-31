/** biome-ignore-all lint/suspicious/noConsole: <> */

/**
 * Builds the audio process (app/tauri/crates/church-hub-audio) into
 * app/tauri/bin/church-hub-audio-<triple>, Tauri's externalBin, where the
 * server finds it in dev and e2e (getAudioProcessPath), and the Host FX
 * plug-in host (app/tauri/crates/plugin-host) next to it as
 * church-hub-plugin-host-<triple>, where the audio process finds it.
 *
 *   bun scripts/build-audio.ts [target triple] [--release] [--if-cargo]
 *
 * - Without a triple: the one `tauri build` is building
 *   (TAURI_ENV_TARGET_TRIPLE), else this machine's.
 * - `--release` for the bundle (compile.ts); dev and e2e take the debug build.
 * - `--if-cargo` (postinstall, e2e): a machine without Rust, or whose build
 *   fails (no ALSA headers…), skips it with a warning instead of failing;
 *   one that reaches the time limit fails all the same.
 * - CHURCH_HUB_AUDIO_LATER=true: `--if-cargo` builds nothing yet. Only
 *   superfactory.yaml's install line sets it, so a task that needs no sound
 *   doesn't wait a minute for it; the e2e setup builds it when a run needs it.
 * - CHURCH_HUB_AUDIO_PREBUILT=true: `--if-cargo` builds nothing. GitHub's
 *   test jobs set it: one job per system builds the programs, the others
 *   download them; so does the installers' build, which needs only the
 *   release ones.
 * - Windows: always with the ASIO host (every USB channel of an X32 or XR18
 *   on the driver's clock), from Steinberg's SDK under GPLv3 (asioSdk.ts:
 *   CPAL_ASIO_DIR, else the pinned download). bindgen needs LLVM's libclang.
 */
import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
} from 'node:fs'
import path from 'node:path'

import { asioSdkDir } from './asioSdk'
import { signMacBinary } from './signMacBinary'
import { hostTargetTriple } from '../src/service/livestream/stream-engine/ffmpeg/hostTargetTriple'
import { audioProcessFile } from '../src/service/mixing/audio/audioProcessFile'
import { pluginHostFile } from '../src/service/mixing/audio/pluginHostFile'

const TAURI_DIR = path.join(import.meta.dir, '..', '..', '..', 'tauri')
const MANIFEST = path.join(TAURI_DIR, 'crates', 'Cargo.toml')
/** Only a build that is stuck takes this long: a first one took 17 to over 20 minutes on GitHub's Intel Macs. */
const BUILD_TIMEOUT_MIN = 45

function hasCargo(): boolean {
  try {
    execFileSync('cargo', ['--version'], { stdio: 'pipe', timeout: 30_000 })
    return true
  } catch (error) {
    console.warn(
      `church-hub-audio: cargo --version failed: ${(error as Error).message}`,
    )
    return false
  }
}

/** The crates' own target dir, or CARGO_TARGET_DIR when one is set. */
function targetDir(): string {
  return (
    process.env.CARGO_TARGET_DIR ?? path.join(TAURI_DIR, 'crates', 'target')
  )
}

/**
 * Whether `outfile` is `built` as cargo last made it: it carries that file's
 * time (set below), and its size unless it was signed since. Half a gigabyte
 * in a debug build, and every test run asks for it.
 */
function isCopyOf(outfile: string, built: string, signed: boolean): boolean {
  const from = statSync(built)
  const to = statSync(outfile, { throwIfNoEntry: false })
  return (
    to !== undefined &&
    Math.abs(to.mtimeMs - from.mtimeMs) < 2 &&
    (signed || to.size === from.size)
  )
}

async function main() {
  const flags = process.argv.slice(2).filter((a) => a.startsWith('--'))
  const host = hostTargetTriple()
  const triple =
    process.argv.slice(2).find((a) => !a.startsWith('--')) ??
    process.env.TAURI_ENV_TARGET_TRIPLE ??
    host
  const release = flags.includes('--release')
  const optional = flags.includes('--if-cargo')
  if (optional && process.env.CHURCH_HUB_AUDIO_PREBUILT === 'true') {
    console.log('church-hub-audio: built elsewhere, not built here')
    return
  }
  if (optional && process.env.CHURCH_HUB_AUDIO_LATER === 'true') {
    console.log(
      'church-hub-audio: not built yet; a task that needs sound runs `bun run build:audio` in app/apps/server',
    )
    return
  }
  if (optional && !hasCargo()) {
    console.log(
      'church-hub-audio: no cargo here, not built (Recordings and the other audio features need it: install Rust, then `bun run build:audio` in app/apps/server)',
    )
    return
  }

  const cross = triple !== host
  const sdk = triple.includes('windows')
    ? await asioSdkDir().catch((error: Error) => {
        // A dev machine offline still gets an audio process; a release never ships without ASIO.
        if (!optional) throw error
        console.warn(
          `church-hub-audio: no ASIO SDK (${error.message}), built without ASIO`,
        )
        return undefined
      })
    : undefined
  const asio = !!sdk
  const env = sdk ? { ...process.env, CPAL_ASIO_DIR: sdk } : process.env
  const args = [
    'build',
    '--manifest-path',
    MANIFEST,
    '-p',
    'church-hub-audio',
    '-p',
    'plugin-host',
    ...(release ? ['--release'] : []),
    ...(cross ? ['--target', triple] : []),
    ...(asio ? ['--features', 'church-hub-audio/asio'] : []),
  ]
  console.log(
    `\x1b[34mBuilding church-hub-audio for ${triple}${release ? ' (release)' : ''}${asio ? ' with ASIO' : ''}...\x1b[0m`,
  )
  try {
    execFileSync('cargo', args, {
      stdio: 'inherit',
      timeout: BUILD_TIMEOUT_MIN * 60_000,
      env,
    })
  } catch (error) {
    // Said even where a failed build is skipped: what needs it would only report it missing, much later.
    if ((error as NodeJS.ErrnoException).code === 'ETIMEDOUT') {
      throw new Error(
        `church-hub-audio: the build was stopped: it reached its limit of ${BUILD_TIMEOUT_MIN} minutes`,
      )
    }
    if (!optional) throw error
    console.warn(
      `church-hub-audio: the build failed, not built (${(error as Error).message}); the audio features stay off until \`bun run build:audio\` in app/apps/server succeeds`,
    )
    return
  }

  const extension = triple.includes('windows') ? '.exe' : ''
  const builtDir = path.join(
    targetDir(),
    ...(cross ? [triple] : []),
    release ? 'release' : 'debug',
  )
  const mac = triple.endsWith('apple-darwin') && process.platform === 'darwin'
  const binaries = [
    ['church-hub-audio', audioProcessFile(triple), 'audio'],
    ['church-hub-plugin-host', pluginHostFile(triple), 'plugin-host'],
  ] as const
  for (const [built, file, entitlements] of binaries) {
    const outfile = path.join(TAURI_DIR, 'bin', file)
    const source = path.join(builtDir, `${built}${extension}`)
    // A release's programs are always copied and signed anew.
    if (!release && isCopyOf(outfile, source, mac)) {
      console.log(`\x1b[32m${built}:\x1b[0m ${outfile} (up to date)`)
      continue
    }
    mkdirSync(path.dirname(outfile), { recursive: true })
    // Copied beside it, then renamed over it: a running server's audio process
    // keeps the old file open, and writing into it fails (ETXTBSY) where a
    // rename doesn't (Linux, macOS).
    const staged = `${outfile}.${process.pid}.tmp`
    copyFileSync(source, staged)
    try {
      renameSync(staged, outfile)
    } catch (error) {
      // Windows refuses to rename over a running .exe: no copy left behind.
      rmSync(staged, { force: true })
      throw error
    }
    if (mac) signMacBinary(outfile, entitlements)
    const { atime, mtime } = statSync(source)
    utimesSync(outfile, atime, mtime)
    console.log(`\x1b[32m${built}:\x1b[0m ${outfile}`)
  }
}

await main()
