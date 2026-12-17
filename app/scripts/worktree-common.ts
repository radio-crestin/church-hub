/**
 * Shared by the worktree scripts (setup, review build, cleanup): a task's
 * ports and review-app identity, running a command, and timing each step.
 */

import { spawnSync } from 'node:child_process'
import {
  accessSync,
  constants,
  existsSync,
  mkdirSync,
  realpathSync,
  renameSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

import { PORTS_PER_SERVER } from '../apps/client/e2e/helpers/server-ports'

/**
 * Each task owns a block of ports for its e2e run, one server per worker:
 * TASK_PORT_BASE + n × TASK_PORT_BLOCK onwards. Blocks never overlap, stay
 * clear of 3000/3001 and the review ports (4100 + n), and stay below the
 * OS's ephemeral range (Linux starts at 32768) up to task ~1000.
 */
export const WORKTREE_E2E_WORKERS = 2
const TASK_PORT_BLOCK = WORKTREE_E2E_WORKERS * PORTS_PER_SERVER
const TASK_PORT_BASE = 20000
const REVIEW_PORT_BASE = 4100

function taskNumberOf(taskId: string | undefined, usage: string): number {
  const taskNumber = Number(taskId?.match(/\d+/)?.[0])
  if (!taskNumber) throw new Error(usage)
  return taskNumber
}

/** A task's own port, the first of its block (T-052 → 20624). */
export function portFor(taskId: string | undefined, usage: string): number {
  return TASK_PORT_BASE + taskNumberOf(taskId, usage) * TASK_PORT_BLOCK
}

/** Every port of a task's block: its server and its e2e workers' ports. */
export function taskPorts(taskId: string | undefined, usage: string): number[] {
  const first = portFor(taskId, usage)
  return Array.from({ length: TASK_PORT_BLOCK }, (_, i) => first + i)
}

/** A task's review-app port: 4100 + its number (T-052 → 4152). */
export function reviewPortFor(
  taskId: string | undefined,
  usage: string,
): number {
  return REVIEW_PORT_BASE + taskNumberOf(taskId, usage)
}

/** The bundle identifier of a task's review app (T-052 → com.church-hub.review.t052). */
export function reviewIdentifier(taskId: string): string {
  return `com.church-hub.review.${taskId.toLowerCase().replace(/[^a-z0-9]/g, '')}`
}

export function run(
  command: string,
  args: string[],
  cwd: string,
  env = process.env,
) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(' ')} failed (exit ${result.status})`,
    )
  }
  return result.stdout.trim()
}

export function step(name: string, action: () => string | undefined) {
  const started = performance.now()
  report(name, started, action())
}

/** step() for an action that has to wait without blocking (a lock's heartbeat). */
export async function stepAsync(
  name: string,
  action: () => Promise<string | undefined>,
) {
  const started = performance.now()
  report(name, started, await action())
}

function report(name: string, started: number, detail: string | undefined) {
  const seconds = ((performance.now() - started) / 1000).toFixed(1)
  console.log(`✓ ${name} (${seconds}s)${detail ? ` — ${detail}` : ''}`)
}

/** The main checkout's root, from inside it or any of its worktrees. */
export function mainCheckoutRoot(cwd: string): string {
  const commonDir = run(
    'git',
    ['rev-parse', '--path-format=absolute', '--git-common-dir'],
    cwd,
  )
  return realpathSync(dirname(commonDir))
}

/** This user's app-data folder: where the OS keeps apps' files. */
function userDataBase(): string {
  const home = homedir()
  if (process.platform === 'darwin')
    return join(home, 'Library', 'Application Support')
  if (process.platform === 'win32')
    return process.env.LOCALAPPDATA || join(home, 'AppData', 'Local')
  return process.env.XDG_DATA_HOME || join(home, '.local', 'share')
}

/** This user's cache folder. */
function userCacheBase(): string {
  const home = homedir()
  if (process.platform === 'darwin') return join(home, 'Library', 'Caches')
  if (process.platform === 'win32')
    return process.env.LOCALAPPDATA || join(home, 'AppData', 'Local')
  return process.env.XDG_CACHE_HOME || join(home, '.cache')
}

/**
 * The developers' own folder, beside the installed app's `church-hub` and
 * never inside it: on Windows `%LOCALAPPDATA%\church-hub` is where the app
 * is installed (its uninstaller deletes it), on macOS
 * `~/Library/Application Support/church-hub` holds its data and
 * `~/Library/Caches/church-hub` its web view's cache.
 */
const DEV_FOLDER = 'church-hub-dev'

/** What older scripts kept in the installed app's folder, by base. */
const FORMER_DEV_FILES = {
  data: ['review-builds'],
  cache: ['review-shells', 'cargo-target', 'ffmpeg', 'macos-release'],
}

let formerDevFilesMoved = false

/**
 * Moves what older scripts kept in the installed app's `church-hub` folder
 * to the developers' own, once per run; a folder in use (a review app
 * running from it on Windows) stays, with a warning.
 */
function moveFormerDevFiles(): void {
  if (formerDevFilesMoved) return
  formerDevFilesMoved = true
  const bases = { data: userDataBase(), cache: userCacheBase() }
  for (const [base, names] of Object.entries(FORMER_DEV_FILES)) {
    const root = bases[base as keyof typeof bases]
    for (const name of names) {
      const from = join(root, 'church-hub', name)
      const to = join(root, DEV_FOLDER, name)
      if (!existsSync(from) || existsSync(to)) continue
      mkdirSync(dirname(to), { recursive: true })
      try {
        renameSync(from, to)
      } catch (error) {
        // Another script, started at the same time, moved it first.
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue
        console.warn(
          `Couldn't move ${from} to ${to} (${error}); remove it by hand.`,
        )
      }
    }
  }
}

/**
 * Where review builds go (review-build.ts), one folder per task: this user's
 * app-data folder, outside every checkout. Worktrees live under ~/Documents,
 * which macOS guards with a privacy prompt that each rebuilt review app asks
 * again, hidden behind its loading page (and Windows' Controlled Folder
 * Access may guard too). In the developers' own folder (DEV_FOLDER).
 */
export function reviewBuildsRoot(): string {
  moveFormerDevFiles()
  return join(userDataBase(), DEV_FOLDER, 'review-builds')
}

/**
 * Where older scripts put review builds, in the installed app's folder: one
 * a review app still ran from (Windows locks it) stayed there.
 */
export function formerReviewBuildsRoot(): string {
  return join(userDataBase(), 'church-hub', 'review-builds')
}

/**
 * This user's cache folder for Church Hub's build caches, shared by every
 * checkout and writable from task sessions, in the developers' own folder
 * (DEV_FOLDER): ~/Library/Caches on macOS, %LOCALAPPDATA% on Windows,
 * $XDG_CACHE_HOME or ~/.cache on Linux.
 */
export function userCacheDir(): string {
  moveFormerDevFiles()
  return join(userCacheBase(), DEV_FOLDER)
}

function isWritable(dir: string) {
  try {
    accessSync(dir, constants.W_OK)
    return true
  } catch {
    return false
  }
}

/**
 * The Cargo target dir the worktrees share: the main checkout's, or the user
 * cache's when the main checkout is read-only (a task session).
 */
export function sharedCargoTarget(mainRoot: string): string {
  const tauri = join(mainRoot, 'app', 'tauri')
  return isWritable(tauri)
    ? join(tauri, 'target')
    : join(userCacheDir(), 'cargo-target')
}
