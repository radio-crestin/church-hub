#!/usr/bin/env bun
/**
 * Builds the desktop app of this checkout for review on this computer and
 * keeps it, with its data, in this user's app-data folder, outside the
 * checkout (reviewBuildsRoot in worktree-common.ts says where and why), ready
 * to open. It is the one thing a reviewer opens (installers for other
 * platforms only on request: pr-build.yml); worktree-cleanup.ts deletes it
 * with the worktree once the task is merged.
 *
 * Fast, and several at once: the Rust shell is compiled once and reused
 * (review-shell.ts); each review build only builds the task's web client and
 * sidecar (seconds) and puts them next to a copy of the shell. Rust compiles
 * only when the task changed app/tauri or app/tauri-plugins.
 *
 * It never meets the user's real Church Hub; its `review-build.json`
 * (read by tauri/src/review.rs) gives it:
 *   - its own port, 4100 + task number (not 3000/3001, not the task's e2e ports:
 *     the app doesn't start while another program holds its port),
 *   - its own data folder, `<out>/data` (database, logs, backups),
 *   - its own bundle identifier, so a running Church Hub (single instance)
 *     and its window state, settings and web storage stay apart,
 *   - no updater: an update would replace it with the real release.
 *
 * Usage, from anywhere inside the checkout (run worktree-setup.ts first):
 *   bun app/scripts/review-build.ts T-023 [--out <dir>]
 * --out puts the app (and its data) elsewhere.
 *
 * Cross-platform, laid out as Tauri's installers do, so it finds its
 * resources and sidecar: macOS `church-hub-T-023.app`; Windows a folder with
 * `church-hub.exe` and the resources beside it; Linux a folder with
 * `usr/bin/church-hub` and `usr/lib/<productName>/` (`usr/lib/Church Hub/`).
 */

import {
  constants,
  copyFileSync,
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import {
  desktopProductName,
  ensureShell,
  SHELL_BINARY,
  shellEntry,
} from './review-shell'
import {
  reviewBuildsRoot,
  reviewIdentifier,
  reviewPortFor,
  run,
  step,
  stepAsync,
} from './worktree-common'

const USAGE =
  'usage: bun app/scripts/review-build.ts <task id, e.g. T-023> [--out <dir>]'
const CLIENT_DIST = 'client-dist'

function parseArgs() {
  const taskId = process.argv[2]
  const port = reviewPortFor(taskId, USAGE)
  const outFlag = process.argv.indexOf('--out')
  const root = realpathSync(
    run('git', ['rev-parse', '--show-toplevel'], process.cwd()),
  )
  const out =
    outFlag > 0
      ? resolve(process.argv[outFlag + 1])
      : join(reviewBuildsRoot(), taskId.toUpperCase())
  return { taskId: taskId.toUpperCase(), port, root, out }
}

/** Without the review shell this branch's app would use port 3000 and the real data. */
function checkShellSupport(app: string) {
  const manifest = readFileSync(join(app, 'tauri', 'Cargo.toml'), 'utf8')
  if (!manifest.includes('review-shell')) {
    throw new Error(
      'this branch predates the shared review shell (no `review-shell` feature in app/tauri/Cargo.toml): rebase it on main first',
    )
  }
  return 'review-shell feature present'
}

/** Where things go inside the review app: Tauri's installed layout per OS. */
function layoutOf(out: string, name: string, productName: string) {
  if (process.platform === 'darwin') {
    const app = join(out, `${name}.app`)
    const resources = join(app, 'Contents', 'Resources')
    return {
      app,
      exeDir: join(app, 'Contents', 'MacOS'),
      resources,
      settingsDir: resources,
      open: app,
    }
  }
  const app = join(out, name)
  if (process.platform === 'win32') {
    return {
      app,
      exeDir: app,
      resources: app,
      settingsDir: app,
      open: join(app, SHELL_BINARY),
    }
  }
  const exeDir = join(app, 'usr', 'bin')
  return {
    app,
    exeDir,
    resources: join(app, 'usr', 'lib', productName),
    settingsDir: exeDir,
    open: join(exeDir, SHELL_BINARY),
  }
}

type Layout = ReturnType<typeof layoutOf>

function buildSidecar(app: string) {
  run(process.execPath, ['run', '--filter', 'server', 'compile'], app)
  return 'tauri/bin'
}

/** The task's own web client, built for the review port straight into the app. */
function buildClient(app: string, port: number, outDir: string) {
  run(
    process.execPath,
    ['x', 'vite', 'build', '--outDir', outDir, '--emptyOutDir'],
    join(app, 'apps', 'client'),
    {
      ...process.env,
      VITE_API_PORT: String(port),
      VITE_SERVER_PORT: String(port),
    },
  )
  return `talks to port ${port}`
}

/** Windows keeps a running app's files locked: say so instead of EBUSY. */
function removeOldApp(layout: Layout) {
  try {
    rmSync(layout.app, { recursive: true, force: true })
  } catch (error) {
    throw new Error(
      `cannot replace ${layout.app}: close the running review app first (${error})`,
    )
  }
}

function copyShell(shell: string, layout: Layout) {
  removeOldApp(layout)
  if (process.platform === 'darwin') {
    cpSync(join(shell, shellEntry()), layout.app, {
      recursive: true,
      verbatimSymlinks: true,
    })
  } else {
    mkdirSync(layout.exeDir, { recursive: true })
    copyFileSync(join(shell, SHELL_BINARY), join(layout.exeDir, SHELL_BINARY))
  }
  return layout.app
}

/**
 * Each external binary (tauri.conf.json `externalBin`: the sidecar, FFmpeg,
 * the audio process and its plug-in host),
 * its newest build for this OS, named as Tauri's bundler names it.
 */
function copyExternalBins(app: string, layout: Layout) {
  const conf = JSON.parse(
    readFileSync(join(app, 'tauri', 'tauri.conf.json'), 'utf8'),
  )
  const bin = join(app, 'tauri', 'bin')
  const copied = (conf.bundle.externalBin as string[]).map((entry) => {
    const base = basename(entry)
    const newest = readdirSync(bin)
      .filter((file) => file.startsWith(`${base}-`))
      .sort(
        (a, b) =>
          statSync(join(bin, b)).mtimeMs - statSync(join(bin, a)).mtimeMs,
      )[0]
    if (!newest) throw new Error(`no ${base}-* in ${bin}`)
    const name = process.platform === 'win32' ? `${base}.exe` : base
    copyFileSync(
      join(bin, newest),
      join(layout.exeDir, name),
      constants.COPYFILE_FICLONE,
    )
    return newest
  })
  return copied.join(', ')
}

/** The task's bundle resources (tauri.conf.json), the web client aside. */
function copyResources(app: string, layout: Layout) {
  const conf = JSON.parse(
    readFileSync(join(app, 'tauri', 'tauri.conf.json'), 'utf8'),
  )
  const resources = conf.bundle.resources as Record<string, string>
  const copied = Object.entries(resources).filter(
    ([, target]) => target !== CLIENT_DIST,
  )
  for (const [source, target] of copied) {
    cpSync(join(app, 'tauri', source), join(layout.resources, target), {
      recursive: true,
    })
  }
  return copied.map(([, target]) => target).join(', ')
}

function writeSettings(
  layout: Layout,
  taskId: string,
  port: number,
  dataDir: string,
) {
  const settings = {
    port,
    dataDir,
    identifier: reviewIdentifier(taskId),
    title: `Church Hub ${taskId} (review build)`,
    clientDist: join(layout.resources, CLIENT_DIST),
  }
  const file = join(layout.settingsDir, 'review-build.json')
  writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`)
  return `port ${port}, ${settings.identifier}`
}

/** macOS reads the app's identity (web storage, single instance) from Info.plist. */
function renameMacApp(layout: Layout, taskId: string, name: string) {
  if (process.platform !== 'darwin') return 'not macOS'
  const plist = join(layout.app, 'Contents', 'Info.plist')
  const values: Record<string, string> = {
    CFBundleIdentifier: reviewIdentifier(taskId),
    CFBundleName: name,
    CFBundleDisplayName: name,
  }
  for (const [key, value] of Object.entries(values)) {
    run('plutil', ['-replace', key, '-string', value, plist], layout.app)
  }
  return reviewIdentifier(taskId)
}

if (!['darwin', 'win32', 'linux'].includes(process.platform))
  throw new Error(`no review build for ${process.platform}`)
const { taskId, port, root, out } = parseArgs()
const app = join(root, 'app')
const dataDir = join(out, 'data')
const name = `church-hub-${taskId}`
const layout = layoutOf(out, name, desktopProductName(app))
const started = performance.now()

step('review shell support', () => checkShellSupport(app))
mkdirSync(dataDir, { recursive: true })
step('sidecar', () => buildSidecar(app))
let shell = ''
await stepAsync('shell', async () => {
  const result = await ensureShell(root)
  shell = result.shell
  return `${result.built ? 'built' : 'reused'} ${result.key}`
})
step('app copied', () => copyShell(shell, layout))
step('client', () =>
  buildClient(app, port, join(layout.resources, CLIENT_DIST)),
)
step('binaries copied', () => copyExternalBins(app, layout))
step('resources', () => copyResources(app, layout))
step('settings', () => writeSettings(layout, taskId, port, dataDir))
step('identity', () => renameMacApp(layout, taskId, name))

const seconds = ((performance.now() - started) / 1000).toFixed(0)
const link = pathToFileURL(layout.open).href
// biome-ignore lint/suspicious/noConsole: the script's result
console.log(
  `\n${taskId} review build (${seconds} s): ${layout.open}\nOpen: ${link}\nPort ${port}, data in ${dataDir}\nTask note: app: ${link}`,
)
