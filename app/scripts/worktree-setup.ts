#!/usr/bin/env bun
/**
 * Makes a fresh git worktree ready for e2e tests in seconds by reusing the
 * main checkout's caches instead of rebuilding them:
 *
 *   1. node_modules from bun's global cache (`bun install` clones or hardlinks),
 *   2. Cargo's target dir: the worktree's app/tauri/.cargo/config.toml points
 *      at the main checkout's (the user cache's when the main checkout is
 *      read-only, see sharedCargoTarget), so `cargo check`/`clippy`/`test`
 *      and the review shell reuse its crates,
 *   3. the external binaries tauri-build requires before compiling (every
 *      `bundle.externalBin` in tauri.conf.json, for this machine's target:
 *      the sidecar and FFmpeg), copied from the main checkout,
 *   4. the Playwright browser in the shared per-user cache (checked, never downloaded),
 *   5. then builds the client for the worktree's own port (the first of the
 *      task's port block, see portFor).
 *
 * Usage, from anywhere inside the worktree:
 *   bun app/scripts/worktree-setup.ts T-052
 *
 * Cross-platform: pure Node/Bun APIs, no shell path interpolation.
 */

import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import {
  mainCheckoutRoot,
  portFor,
  run,
  sharedCargoTarget,
  step,
  WORKTREE_E2E_WORKERS,
} from './worktree-common'
import { hostTargetTriple } from '../apps/server/src/service/livestream/stream-engine/ffmpeg/hostTargetTriple'

const USAGE = 'usage: bun app/scripts/worktree-setup.ts <task id, e.g. T-052>'

function findCheckouts() {
  const worktreeRoot = realpathSync(
    run('git', ['rev-parse', '--show-toplevel'], process.cwd()),
  )
  const mainRoot = mainCheckoutRoot(process.cwd())
  if (worktreeRoot === mainRoot) {
    throw new Error('this is the main checkout: run it inside a worktree')
  }
  return {
    worktreeApp: join(worktreeRoot, 'app'),
    mainRoot,
    mainApp: join(mainRoot, 'app'),
  }
}

function installDependencies(worktreeApp: string) {
  run(process.execPath, ['install'], worktreeApp)
  return undefined
}

function shareCargoTarget(worktreeApp: string, mainRoot: string) {
  const mainTarget = sharedCargoTarget(mainRoot)
  const cargoDir = join(worktreeApp, 'tauri', '.cargo')
  mkdirSync(cargoDir, { recursive: true })
  // JSON string escaping is valid TOML, so Windows backslashes survive.
  writeFileSync(
    join(cargoDir, 'config.toml'),
    `[build]\ntarget-dir = ${JSON.stringify(mainTarget)}\n`,
  )
  return mainTarget
}

/**
 * The files tauri.conf.json's `bundle.externalBin` names for this machine's
 * target (`bin/<name>-<triple>[.exe]`, relative to app/tauri), as Tauri
 * looks them up.
 */
function externalBinFiles(app: string): string[] {
  const config = JSON.parse(
    readFileSync(join(app, 'tauri', 'tauri.conf.json'), 'utf8'),
  ) as { bundle?: { externalBin?: string[] } }
  const triple = hostTargetTriple()
  const extension = triple.includes('windows') ? '.exe' : ''
  return (config.bundle?.externalBin ?? []).map(
    (bin) => `${bin}-${triple}${extension}`,
  )
}

function copyExternalBins(worktreeApp: string, mainApp: string) {
  const files = externalBinFiles(worktreeApp)
  const missing = files.filter(
    (file) => !existsSync(join(mainApp, 'tauri', file)),
  )
  for (const file of files) {
    const source = join(mainApp, 'tauri', file)
    const target = join(worktreeApp, 'tauri', file)
    // Clones on APFS/btrfs/ReFS, plain copy elsewhere.
    if (existsSync(source) && !existsSync(target))
      copyFileSync(source, target, constants.COPYFILE_FICLONE)
  }
  if (missing.length > 0) {
    return `MISSING in the main checkout: ${missing.join(', ')}; cargo check needs them (\`bun run --filter server compile\` there makes both)`
  }
  return files.join(', ')
}

function checkBrowser(worktreeApp: string) {
  const plan = run(
    process.execPath,
    ['x', 'playwright', 'install', '--dry-run', 'chromium-headless-shell'],
    worktreeApp,
  )
  const location = plan.match(/Install location:\s*(.+)/)?.[1]?.trim()
  if (location && existsSync(join(location, 'INSTALLATION_COMPLETE')))
    return location
  return `MISSING ${location}: run \`bunx playwright install chromium-headless-shell\` once (see .claude/rules/task-worktrees.md if it hangs)`
}

function buildClient(worktreeApp: string, port: number) {
  const env = {
    ...process.env,
    VITE_API_PORT: String(port),
    VITE_SERVER_PORT: String(port),
  }
  run(
    process.execPath,
    ['scripts/ensure-client-build.ts'],
    join(worktreeApp, 'apps', 'client'),
    env,
  )
  return `dist/ talks to port ${port}`
}

const port = portFor(process.argv[2], USAGE)
const { worktreeApp, mainRoot, mainApp } = findCheckouts()
step('dependencies', () => installDependencies(worktreeApp))
step('cargo target shared', () => shareCargoTarget(worktreeApp, mainRoot))
step('tauri external binaries', () => copyExternalBins(worktreeApp, mainApp))
step('playwright browser', () => checkBrowser(worktreeApp))
step('client build', () => buildClient(worktreeApp, port))
console.log(
  `\nTest: sf test --affected (bun run test:affected in app/); one spec: cd app/apps/client && CI=1 E2E_WORKERS=${WORKTREE_E2E_WORKERS} TEST_PORT=${port} bunx playwright test <spec> --retries=2`,
)
