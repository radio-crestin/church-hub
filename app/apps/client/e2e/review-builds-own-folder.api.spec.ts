import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { LOCK_STALE_MS, withLock } from '../../../scripts/review-shell-lock'

const SCRIPTS = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'scripts',
)
const WORKTREE_COMMON = join(SCRIPTS, 'worktree-common.ts')

/**
 * Review builds and the developers' caches live in their own `church-hub-dev`
 * folder, never in the installed app's `church-hub` (on Windows its install
 * folder, which its uninstaller deletes; on macOS its data and web view
 * cache). What older scripts left there moves over, and the installed app's
 * own files stay where they are.
 */

/** The user's app-data and cache folders under `home`, as each OS has them. */
function bases(home: string) {
  if (process.platform === 'darwin') {
    return {
      data: join(home, 'Library', 'Application Support'),
      cache: join(home, 'Library', 'Caches'),
    }
  }
  if (process.platform === 'win32') {
    const local = join(home, 'AppData', 'Local')
    return { data: local, cache: local }
  }
  return { data: join(home, '.local', 'share'), cache: join(home, '.cache') }
}

/** Asks worktree-common, run as this user with `home`, where our folders are. */
function devFolders(home: string): { builds: string; cache: string } {
  const result = spawnSync(
    'bun',
    [
      '-e',
      `const c = await import(${JSON.stringify(WORKTREE_COMMON)}); console.log(JSON.stringify({ builds: c.reviewBuildsRoot(), cache: c.userCacheDir() }))`,
    ],
    {
      encoding: 'utf8',
      timeout: 30_000,
      env: {
        ...process.env,
        HOME: home,
        USERPROFILE: home,
        LOCALAPPDATA: join(home, 'AppData', 'Local'),
        XDG_DATA_HOME: join(home, '.local', 'share'),
        XDG_CACHE_HOME: join(home, '.cache'),
      },
    },
  )
  expect(result.status, result.stderr).toBe(0)
  return JSON.parse(result.stdout.trim().split('\n').at(-1) as string)
}

/**
 * And task sessions see the main checkout read-only and run in their own pid
 * namespaces (T-217): the review shell's lock lives in a shared cache and
 * must not trust a holder's pid, and `bun install` must not rewrite a
 * read-only .git/config.
 */
test('review builds and caches go to church-hub-dev, never the installed app’s folder, and build from a task session', async () => {
  await test.step('what older scripts left in the installed app’s folder moves over; the app’s own files stay', () => {
    const home = mkdtempSync(join(tmpdir(), 'dev-folder-'))
    try {
      const { data, cache } = bases(home)
      const appData = join(data, 'church-hub')
      const appCache = join(cache, 'church-hub')
      mkdirSync(join(appData, 'review-builds', 'T-1'), { recursive: true })
      mkdirSync(join(appCache, 'review-shells', 'shell-key'), {
        recursive: true,
      })
      mkdirSync(join(appCache, 'WebKit'), { recursive: true })
      writeFileSync(join(appData, 'app.db'), 'the church’s data')

      const { builds, cache: devCache } = devFolders(home)
      expect({ builds, cache: devCache }).toEqual({
        builds: join(data, 'church-hub-dev', 'review-builds'),
        cache: join(cache, 'church-hub-dev'),
      })

      expect(existsSync(join(builds, 'T-1'))).toBe(true)
      expect(existsSync(join(devCache, 'review-shells', 'shell-key'))).toBe(
        true,
      )
      expect(existsSync(join(appData, 'review-builds'))).toBe(false)
      expect(existsSync(join(appCache, 'review-shells'))).toBe(false)
      expect(readdirSync(appData)).toContain('app.db')
      expect(readdirSync(appCache)).toContain('WebKit')
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })

  await test.step('a stale review lock is taken over despite a live pid; bun install leaves a read-only .git/config alone', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'review-lock-'))
    try {
      const lock = join(dir, '.review-build.lock')
      mkdirSync(lock)
      writeFileSync(join(lock, 'pid'), String(process.pid))
      const past = new Date(Date.now() - LOCK_STALE_MS - 60_000)
      utimesSync(lock, past, past)
      let ran = false
      await withLock(dir, async () => {
        ran = true
      })
      expect(ran).toBe(true)
      expect(existsSync(lock)).toBe(false)

      const git = (args: string[]) =>
        spawnSync('git', args, { cwd: dir, encoding: 'utf8' })
      git(['init', '-q'])
      git(['config', 'core.hooksPath', '.githooks'])
      chmodSync(join(dir, '.git'), 0o555)
      const run = spawnSync('node', [join(SCRIPTS, 'install-git-hooks.js')], {
        cwd: dir,
        encoding: 'utf8',
        timeout: 30_000,
      })
      chmodSync(join(dir, '.git'), 0o755)
      expect(run.status, run.stderr).toBe(0)
    } finally {
      chmodSync(dir, 0o755)
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
