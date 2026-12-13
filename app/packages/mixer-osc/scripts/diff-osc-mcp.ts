#!/usr/bin/env bun
/**
 * Shows how the vendored console core differs from osc-mcp: our local
 * patches, or what osc-mcp changed since the pinned commit.
 *
 *   bun app/packages/mixer-osc/scripts/diff-osc-mcp.ts <osc-mcp checkout> [ref]
 *
 * `ref` defaults to the pinned commit in README.md. Files only Church Hub has
 * (logger.ts, device/workdir.ts, playbooks/files.ts, the index files) and
 * the ports of changes/mixer-watcher.ts (changes/*) are left out.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'

const PACKAGE = join(import.meta.dir, '..')
const OWN_FILES = new Set([
  'logger.ts',
  'index.ts',
  'device/workdir.ts',
  'playbooks/files.ts',
  'testing/index.ts',
  'changes/own-writes.ts',
  'changes/knob-changes.ts',
])

function pinnedCommit(): string {
  const readme = readFileSync(join(PACKAGE, 'README.md'), 'utf8')
  const match = /osc-mcp commit `([0-9a-f]{40})`/.exec(readme)
  if (!match?.[1]) throw new Error('No pinned commit in README.md')
  return match[1]
}

function vendoredFiles(dir = join(PACKAGE, 'src')): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? vendoredFiles(path) : [path]
  })
}

/** Where a vendored file lives in osc-mcp: tests' helpers moved to src/testing. */
function upstreamPath(local: string): string {
  return local.startsWith('testing/')
    ? `tests/helpers/${local.slice('testing/'.length)}`
    : `src/${local}`
}

const [checkout, ref = pinnedCommit()] = process.argv.slice(2)
if (!checkout) {
  console.error('usage: bun diff-osc-mcp.ts <osc-mcp checkout> [ref]')
  process.exit(1)
}
const scratch = mkdtempSync(join(tmpdir(), 'mixer-osc-'))
try {
  for (const path of vendoredFiles()) {
    const local = relative(join(PACKAGE, 'src'), path).replaceAll('\\', '/')
    if (OWN_FILES.has(local)) continue
    const upstream = execFileSync(
      'git',
      ['-C', checkout, 'show', `${ref}:${upstreamPath(local)}`],
      { stdio: 'pipe', timeout: 10_000 },
    )
    const copy = join(scratch, local)
    mkdirSync(dirname(copy), { recursive: true })
    writeFileSync(copy, upstream)
    spawnSync('git', ['diff', '--no-index', '--', copy, path], {
      stdio: 'inherit',
      timeout: 10_000,
    })
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
