import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

const SCRIPT = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'scripts',
  'check-case-collisions.ts',
)

/**
 * Runs the guard in a new git repo tracking these (empty) files. They go
 * straight into git's index: a case-insensitive disk (macOS, Windows) would
 * keep only one of `README.md` and `readme.md`.
 */
function checkRepo(files: string[]) {
  const repo = mkdtempSync(join(tmpdir(), 'church-hub-case-'))
  try {
    const git = (...args: string[]) =>
      execFileSync('git', args, {
        cwd: repo,
        stdio: 'pipe',
        timeout: 10_000,
        encoding: 'utf8',
      }).trim()
    git('init', '-q')
    const empty = execFileSync('git', ['hash-object', '-w', '--stdin'], {
      cwd: repo,
      input: '',
      encoding: 'utf8',
      timeout: 10_000,
    }).trim()
    for (const file of files) {
      git('update-index', '--add', '--cacheinfo', `100644,${empty},${file}`)
    }
    return spawnSync('bun', [SCRIPT], {
      cwd: repo,
      encoding: 'utf8',
      timeout: 30_000,
    })
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

/**
 * StripClipboard.tsx and stripClipboard.ts collided on macOS and Windows, so
 * the client didn't build there (T-340). `bun run lint` now runs this guard.
 */
test.describe('case collisions guard', () => {
  test('the repository has no paths that differ only by case', () => {
    const run = spawnSync('bun', [SCRIPT], {
      encoding: 'utf8',
      timeout: 60_000,
    })
    expect(run.status, run.stderr).toBe(0)
  })

  test('paths that are distinct on every OS pass', () => {
    const run = checkRepo([
      'a/Strip.tsx',
      'a/stripStore.ts',
      'a/Strip.css',
      'b/strip.ts',
    ])
    expect(run.status, run.stderr).toBe(0)
  })

  for (const [what, files] of [
    ['import specifiers', ['a/StripClipboard.tsx', 'a/stripClipboard.ts']],
    ['file names', ['README.md', 'readme.md']],
    ['folders', ['Mixing/a.ts', 'mixing/b.ts']],
  ] as const) {
    test(`${what} that differ only by case fail`, () => {
      const run = checkRepo([...files])
      expect(run.status).toBe(1)
      expect(run.stderr).toContain('differ only by case')
    })
  }
})
