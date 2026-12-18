/** biome-ignore-all lint/suspicious/noConsole: <> */

/**
 * Builds the audio process (app/tauri/crates/church-hub-audio) into
 * app/tauri/bin/church-hub-audio-<triple>, Tauri's externalBin, where the
 * server finds it in dev and e2e (getAudioProcessPath).
 *
 *   bun scripts/build-audio.ts [target triple] [--release] [--if-cargo]
 *
 * - Without a triple: the one `tauri build` is building
 *   (TAURI_ENV_TARGET_TRIPLE), else this machine's.
 * - `--release` for the bundle (compile.ts); dev and e2e take the debug build.
 * - `--if-cargo` (postinstall, e2e): a machine without Rust, or whose build
 *   fails (no ALSA headers…), skips it with a warning instead of failing.
 * - Windows: always with the ASIO host (every USB channel of an X32 or XR18
 *   on the driver's clock), from Steinberg's SDK under GPLv3 (asioSdk.ts:
 *   CPAL_ASIO_DIR, else the pinned download). bindgen needs LLVM's libclang.
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import path from 'node:path'

import { asioSdkDir } from './asioSdk'
import { signMacBinary } from './signMacBinary'
import { hostTargetTriple } from '../src/service/livestream/stream-engine/ffmpeg/hostTargetTriple'
import { audioProcessFile } from '../src/service/mixing/audio/audioProcessFile'

const TAURI_DIR = path.join(import.meta.dir, '..', '..', '..', 'tauri')
const MANIFEST = path.join(TAURI_DIR, 'crates', 'Cargo.toml')
/** First builds compile cpal and its host bindings: a few minutes at most. */
const BUILD_TIMEOUT_MS = 20 * 60_000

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

async function main() {
  const flags = process.argv.slice(2).filter((a) => a.startsWith('--'))
  const host = hostTargetTriple()
  const triple =
    process.argv.slice(2).find((a) => !a.startsWith('--')) ??
    process.env.TAURI_ENV_TARGET_TRIPLE ??
    host
  const release = flags.includes('--release')
  const optional = flags.includes('--if-cargo')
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
    ...(release ? ['--release'] : []),
    ...(cross ? ['--target', triple] : []),
    ...(asio ? ['--features', 'asio'] : []),
  ]
  console.log(
    `\x1b[34mBuilding church-hub-audio for ${triple}${release ? ' (release)' : ''}${asio ? ' with ASIO' : ''}...\x1b[0m`,
  )
  try {
    execFileSync('cargo', args, {
      stdio: 'inherit',
      timeout: BUILD_TIMEOUT_MS,
      env,
    })
  } catch (error) {
    if (!optional) throw error
    console.warn(
      `church-hub-audio: the build failed, not built (${(error as Error).message}); the audio features stay off until \`bun run build:audio\` in app/apps/server succeeds`,
    )
    return
  }

  const extension = triple.includes('windows') ? '.exe' : ''
  const built = path.join(
    targetDir(),
    ...(cross ? [triple] : []),
    release ? 'release' : 'debug',
    `church-hub-audio${extension}`,
  )
  const outfile = path.join(TAURI_DIR, 'bin', audioProcessFile(triple))
  mkdirSync(path.dirname(outfile), { recursive: true })
  // Copied beside it, then renamed over it: a running server's audio process
  // keeps the old file open, and writing into it fails (ETXTBSY) where a
  // rename doesn't (Linux, macOS).
  const staged = `${outfile}.${process.pid}.tmp`
  copyFileSync(built, staged)
  try {
    renameSync(staged, outfile)
  } catch (error) {
    // Windows refuses to rename over a running .exe: no copy left behind.
    rmSync(staged, { force: true })
    throw error
  }
  if (triple.endsWith('apple-darwin') && process.platform === 'darwin')
    signMacBinary(outfile, 'audio')
  console.log(`\x1b[32mchurch-hub-audio:\x1b[0m ${outfile}`)
}

await main()
