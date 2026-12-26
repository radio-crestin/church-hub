/**
 * The sidecar as the desktop app installs it (compiled, laid out like the
 * Linux package) on a data folder of its own, for measuring. Linux only: the
 * CPU and memory of its processes are read from /proc.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import {
  cpSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'

const APP_DIR = resolve(import.meta.dir, '../../../..')
const TRIPLE = 'x86_64-unknown-linux-gnu'
const BINARIES = {
  sidecar: 'church-hub-sidecar',
  'church-hub-ffmpeg': 'church-hub-ffmpeg',
  'church-hub-audio': 'church-hub-audio',
  'church-hub-plugin-host': 'church-hub-plugin-host',
}

/** Copies the built sidecar, client and resources into `root` as the package does. */
export function layOutInstall(root: string) {
  const binDir = join(root, 'usr/bin')
  const resourcesDir = join(root, 'usr/lib/Church Hub')
  mkdirSync(binDir, { recursive: true })
  mkdirSync(resourcesDir, { recursive: true })
  for (const [name, built] of Object.entries(BINARIES)) {
    cpSync(join(APP_DIR, 'tauri/bin', `${built}-${TRIPLE}`), join(binDir, name))
  }
  const resources: [string, string][] = [
    ['apps/client/dist', 'client-dist'],
    ['apps/server/python', 'python'],
    // As tauri.conf.json's bundle.resources names them.
    ...['default-backgrounds', 'theme-backgrounds', 'song-libraries'].map(
      (name): [string, string] => [`tauri/resources/${name}`, name],
    ),
    ['tauri/resources/midi-native', 'midi-native'],
  ]
  for (const [from, to] of resources) {
    const source = join(APP_DIR, from)
    if (existsSync(source))
      cpSync(source, join(resourcesDir, to), { recursive: true })
  }
}

export interface InstalledApp {
  url: string
  pid: number
  stop(): Promise<void>
}

export async function startInstalledApp(options: {
  installRoot: string
  dataDir: string
  port: number
  env?: Record<string, string>
}): Promise<InstalledApp> {
  const { installRoot, dataDir, port, env } = options
  const resourcesDir = join(installRoot, 'usr/lib/Church Hub')
  mkdirSync(dataDir, { recursive: true })
  writeFileSync(join(dataDir, 'lan-access.json'), JSON.stringify({ on: true }))
  const child = spawn(join(installRoot, 'usr/bin/sidecar'), [], {
    env: {
      ...process.env,
      TZ: 'UTC',
      NODE_ENV: 'production',
      TAURI_MODE: 'true',
      PORT: String(port),
      CHURCH_HUB_LISTEN_HOST: '127.0.0.1',
      CHURCH_HUB_SECRET_STORE: 'file',
      CHURCH_HUB_EXIT_WITH_PARENT: 'true',
      CHURCH_HUB_RESOURCES_DIR: resourcesDir,
      CLIENT_DIST_PATH:
        process.env.CLIENT_DIST_PATH ?? join(resourcesDir, 'client-dist'),
      CHURCH_HUB_DATA_DIR: dataDir,
      DATABASE_PATH: join(dataDir, 'app.db'),
      // Never the real service: this church is made up.
      CHURCH_HUB_BACKEND_URL: 'https://backend.measure.invalid',
      CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
      ...env,
    },
    // Its stdin stays open: the sidecar quits when the shell's end closes.
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  const log = createWriteStream(join(dataDir, 'sidecar.log'))
  child.stdout.pipe(log, { end: false })
  child.stderr.pipe(log, { end: false })
  const url = `http://localhost:${port}`
  await answers(child, `http://127.0.0.1:${port}/health`, dataDir)
  return { url, pid: child.pid as number, stop: () => stop(child) }
}

async function answers(child: ChildProcess, url: string, dataDir: string) {
  const deadline = Date.now() + 240_000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break
    const health = await fetch(url, { signal: AbortSignal.timeout(2000) })
      .then((res) => res.json() as Promise<{ ready?: boolean }>)
      .catch(() => null)
    if (health?.ready) return
    await Bun.sleep(250)
  }
  child.kill('SIGKILL')
  throw new Error(`the sidecar did not start: see ${dataDir}/sidecar.log`)
}

function stop(child: ChildProcess): Promise<void> {
  return new Promise((done) => {
    if (child.exitCode !== null) return done()
    child.once('exit', () => done())
    child.kill('SIGTERM')
    setTimeout(() => child.kill('SIGKILL'), 10_000).unref()
  })
}
