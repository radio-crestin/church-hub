/** biome-ignore-all lint/suspicious/noConsole: <> */

/**
 * Compiles apps/server into Tauri's sidecar
 * (app/tauri/bin/church-hub-sidecar-<triple>), with what the bundle needs for
 * the same target: its MIDI native module and its FFmpeg.
 *
 *   bun scripts/compile.ts [target triple]
 *
 * Without a triple it builds for the target `tauri build` is building
 * (TAURI_ENV_TARGET_TRIPLE, set for its beforeBuildCommand, build:apps), else
 * for this machine. Another target is cross-compiled, e.g. x86_64-apple-darwin
 * on an Apple Silicon Mac (CI's Intel build, scripts/release/buildMacosSigned.ts).
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { $ } from 'bun'

import { setLinuxRunpath } from './setLinuxRunpath'
import { signMacBinary } from './signMacBinary'
import { WORKER_ENTRYPOINTS } from './workerEntrypoints'
import packageJson from '../../../package.json'
import { hostTargetTriple } from '../src/service/livestream/stream-engine/ffmpeg/hostTargetTriple'

/** Per Rust target triple: Bun's compile target and the MIDI prebuild folder. */
const TARGETS: Record<string, { bun: string; midiPrebuild: string }> = {
  'aarch64-apple-darwin': {
    bun: 'bun-darwin-arm64',
    midiPrebuild: 'midi-darwin-arm64',
  },
  'x86_64-apple-darwin': {
    bun: 'bun-darwin-x64',
    midiPrebuild: 'midi-darwin-x64',
  },
  'aarch64-unknown-linux-gnu': {
    bun: 'bun-linux-arm64',
    midiPrebuild: 'midi-linux-arm64',
  },
  'x86_64-unknown-linux-gnu': {
    bun: 'bun-linux-x64',
    midiPrebuild: 'midi-linux-x64',
  },
  'x86_64-pc-windows-msvc': {
    bun: 'bun-windows-x64',
    midiPrebuild: 'midi-win32-x64',
  },
}

const BINARY_NAME = `${packageJson.name}-sidecar`
const OUTDIR = path.join(__dirname, '..', '..', '..', 'tauri', 'bin')
const RESOURCES_DIR = path.join(
  __dirname,
  '..',
  '..',
  '..',
  'tauri',
  'resources',
)

/**
 * Copies the target's MIDI native module prebuild to the resources folder,
 * over the one a build for another target left there: a missing prebuild
 * stops the build rather than ship that one.
 */
function copyMidiPrebuild(prebuildName: string): void {
  const midiPrebuildsDir = path.join(
    __dirname,
    '..',
    '..',
    '..',
    'node_modules',
    '@julusian',
    'midi',
    'prebuilds',
  )

  const sourceDir = path.join(midiPrebuildsDir, prebuildName)
  const sourceFile = path.join(sourceDir, 'node-napi-v7.node')

  if (!existsSync(sourceFile)) {
    throw new Error(`MIDI prebuild not found at ${sourceFile}`)
  }

  // Create resources/midi-native directory if it doesn't exist
  const destDir = path.join(RESOURCES_DIR, 'midi-native')
  if (!existsSync(destDir)) {
    mkdirSync(destDir, { recursive: true })
  }

  // Copy the native module with a platform-specific name
  const destFile = path.join(destDir, 'midi.node')
  copyFileSync(sourceFile, destFile)
  console.log(
    `\x1b[32mCopied MIDI native module:\x1b[0m ${sourceFile} -> ${destFile}`,
  )
}

async function main() {
  const host = hostTargetTriple()
  const triple = process.argv[2] ?? process.env.TAURI_ENV_TARGET_TRIPLE ?? host
  const target = TARGETS[triple]
  if (!target) {
    throw new Error(
      `No sidecar target ${triple}; known: ${Object.keys(TARGETS).join(', ')}`,
    )
  }

  const extension = triple.includes('windows') ? '.exe' : ''
  const outfile = path.join(OUTDIR, `${BINARY_NAME}-${triple}${extension}`)

  console.log(`\x1b[36mTarget:\x1b[0m ${triple}`)
  console.log(`\x1b[36mOutput binary:\x1b[0m ${outfile}`)

  // Generate embedded migrations before compiling
  console.log('\x1b[34mGenerating embedded migrations...\x1b[0m')
  await $`bun run ${path.join(__dirname, 'generate-embedded-migrations.ts')}`

  // Copy MIDI native modules to resources folder
  console.log('\x1b[34mCopying MIDI native modules...\x1b[0m')
  copyMidiPrebuild(target.midiPrebuild)

  // The bundled FFmpeg (Tauri externalBin bin/church-hub-ffmpeg), this
  // target's only: a build without it must not pass.
  console.log('\x1b[34mFetching FFmpeg...\x1b[0m')
  await $`bun ${path.join(__dirname, 'fetch-ffmpeg.ts')} ${triple} --strict`

  // The audio process (Tauri externalBin bin/church-hub-audio), built from
  // app/tauri/crates for this target: the only process opening sound cards;
  // and the Host FX plug-in host it runs (bin/church-hub-plugin-host).
  console.log('\x1b[34mBuilding the audio process...\x1b[0m')
  await $`bun ${path.join(__dirname, 'build-audio.ts')} ${triple} --release`

  // No credentials are embedded in the binary: Google OAuth (YouTube AND the
  // Drive backup) goes through Church Hub's backend, which holds the client
  // id/secret server-side.
  console.log('\x1b[34mCompiling server with Bun...\x1b[0m')
  // Every worker thread is its own entrypoint (Bun bundles each separately).
  // CHURCH_HUB_BUILD_* values set while building are baked into the binary
  // (the backend's, getBackendBaseUrl).
  const bunTarget = triple === host ? 'bun' : target.bun
  await $`bun build --compile --production --minify --minify-syntax --target ${bunTarget} --env=${'CHURCH_HUB_BUILD_*'} --bundle ./src/index.ts ${WORKER_ENTRYPOINTS.map((entry) => `./${entry}`)} --outfile ${outfile}`
  if (triple.includes('linux')) await setLinuxRunpath(outfile)
  if (triple.endsWith('apple-darwin') && process.platform === 'darwin')
    signMacBinary(outfile, 'sidecar')

  console.log('\x1b[32mDone! Binary created at:\x1b[0m', outfile)
}

main().catch((err) => {
  console.error('Build failed:', err)
  process.exit(1)
})
