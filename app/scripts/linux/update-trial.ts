#!/usr/bin/env bun
/**
 * Tries an in-app update of the AppImage on this computer, with no release and
 * without the release's key: builds 0.1.900 and 0.1.901 with a key of its own,
 * serves the second as the update of the first until Ctrl-C, and prints which
 * file to open. The app is a review build (own port, data and identity), so it
 * never meets an installed Church Hub.
 *
 * Usage (run worktree-setup.ts first; open the app in a desk, docs/linux-desk.md):
 *   bun app/scripts/linux/update-trial.ts T-434 [--wrong-key] [--built]
 * --wrong-key signs the update with another key: the app must refuse it.
 * --built serves the two versions of the last run again.
 */
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { readTauriConfig } from '../release/readTauriConfig'
import { cargoTargetDir } from '../review-shell'
import {
  portFor,
  reviewIdentifier,
  reviewPortFor,
  run,
  stepAsync,
} from '../worktree-common'

const USAGE =
  'usage: bun app/scripts/linux/update-trial.ts <task id, e.g. T-434> [--wrong-key] [--built]'
const OLD = '0.1.900'
const NEW = '0.1.901'

const taskId = process.argv[2]
const appPort = reviewPortFor(taskId, USAGE)
const updatePort = portFor(taskId, USAGE)
const app = resolve(import.meta.dir, '..', '..')
const dir = join(tmpdir(), 'update-trial')
const { productName } = readTauriConfig()
const fileOf = (version: string) => join(dir, `${version}.AppImage`)

function tauri(args: string[], env = process.env) {
  return run(process.execPath, ['x', 'tauri', ...args], app, env)
}

/** A key pair without a password, made for this trial only; its public half. */
function makeKey(name: string): string {
  const file = join(dir, name)
  tauri(['signer', 'generate', '--ci', '--force', '-p', '', '-w', file])
  return readFileSync(`${file}.pub`, 'utf8').trim()
}

function writeSettings(): string {
  const file = join(dir, 'review-build.json')
  const settings = {
    port: appPort,
    dataDir: join(dir, 'data'),
    identifier: `${reviewIdentifier(taskId)}.update`,
    title: 'Church Hub update trial',
    clientDist: join(app, 'apps', 'client', 'dist'),
    updateEndpoint: `http://127.0.0.1:${updatePort}/latest.json`,
  }
  writeFileSync(file, JSON.stringify(settings, null, 2))
  return file
}

/** The web client and the sidecar are built for the first version only. */
function build(version: string, pubkey: string, settings: string) {
  const config = {
    version,
    build: version === OLD ? {} : { beforeBuildCommand: null },
    bundle: {
      createUpdaterArtifacts: false,
      linux: {
        appimage: { files: { '/usr/bin/review-build.json': settings } },
      },
    },
    plugins: { updater: { pubkey, dangerousInsecureTransportProtocol: true } },
  }
  tauri(
    [
      ...['build', '--features', 'review-shell', '--bundles', 'appimage'],
      ...['--config', JSON.stringify(config)],
    ],
    {
      ...process.env,
      VITE_API_PORT: String(appPort),
      VITE_SERVER_PORT: String(appPort),
    },
  )
  const built = `${productName}_${version}_amd64.AppImage`
  copyFileSync(
    join(cargoTargetDir(app), 'release', 'bundle', 'appimage', built),
    fileOf(version),
  )
  chmodSync(fileOf(version), 0o755)
  return fileOf(version)
}

if (!process.argv.includes('--built')) {
  mkdirSync(join(dir, 'data'), { recursive: true })
  const pubkey = makeKey('trusted.key')
  makeKey('other.key')
  const settings = writeSettings()
  for (const version of [OLD, NEW])
    await stepAsync(version, async () => build(version, pubkey, settings))
}

const key = process.argv.includes('--wrong-key') ? 'other.key' : 'trusted.key'
tauri(['signer', 'sign', '-f', join(dir, key), '-p', '', fileOf(NEW)])
const latest = {
  version: NEW,
  notes: 'An update trial',
  pub_date: new Date().toISOString(),
  platforms: {
    'linux-x86_64-appimage': {
      url: `http://127.0.0.1:${updatePort}/${NEW}.AppImage`,
      signature: readFileSync(`${fileOf(NEW)}.sig`, 'utf8'),
    },
  },
}

// The app replaces the file it runs from: a copy, so the trial can start over.
const opened = join(dir, `${productName}.AppImage`)
copyFileSync(fileOf(OLD), opened)
Bun.serve({
  hostname: '127.0.0.1',
  port: updatePort,
  fetch: ({ url }) =>
    new URL(url).pathname === '/latest.json'
      ? Response.json(latest)
      : new Response(Bun.file(fileOf(NEW))),
})
// biome-ignore lint/suspicious/noConsole: script output
console.log(
  `${NEW} is served, signed with ${key}. Open ${OLD}:\n  app/scripts/linux/desk.sh run "${opened}"`,
)
