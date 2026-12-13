/** The commit a build is made from, and whether tracked files differ from it. */
import { execFileSync } from 'node:child_process'

import { APP_DIR } from '../mobile/run'

function git(args: string[]): string {
  return execFileSync('git', args, {
    cwd: APP_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 60_000,
  })
    .toString()
    .trim()
}

export function checkoutState() {
  return {
    commit: git(['rev-parse', 'HEAD']),
    dirty: git(['status', '--porcelain', '--untracked-files=no']) !== '',
  }
}

/** The commit a tag points at, after fetching the release tags. */
export function tagCommit(tag: string): string {
  git(['fetch', '--quiet', 'origin', 'tag', tag])
  return git(['rev-parse', `${tag}^{commit}`])
}
