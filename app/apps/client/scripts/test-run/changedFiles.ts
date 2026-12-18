import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { REPO_ROOT } from './repoPaths'

const git = (args: string[]) =>
  execFileSync('git', args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 60_000,
  })

const lines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim().split('\\').join('/'))
    .filter(Boolean)

/**
 * The files a task changed, repo-relative, uncommitted and untracked ones
 * included. Superfactory's test queue lists them in SF_CHANGED_FILES; without
 * it they come from git, against `base` (default: the merge-base with
 * origin/main).
 */
export function changedFiles(base: string | undefined): string[] {
  const listed = process.env.SF_CHANGED_FILES
  if (listed) return [...new Set(lines(readFileSync(listed, 'utf8')))]
  const from =
    base || git(['merge-base', 'HEAD', 'origin/main']).trim() || 'origin/main'
  return [
    ...new Set([
      ...lines(git(['diff', '--name-only', from])),
      ...lines(git(['ls-files', '--others', '--exclude-standard'])),
    ]),
  ]
}
