import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { makeTempDir } from './temp-dir'

const REPO_DIR = fileURLToPath(new URL('../../../../..', import.meta.url))
const MODULES_DIR = join(REPO_DIR, 'app/node_modules')

/** What a released server needs of its version to run from its source. */
const NEEDED = [
  'app/package.json',
  'app/apps/server',
  // Shared with the client: the server reads some of its files.
  'app/apps/client/package.json',
  'app/apps/client/src',
  'app/packages',
]

const git = (...args: string[]) =>
  execFileSync('git', args, {
    cwd: REPO_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 1024 ** 3,
    timeout: 120_000,
  })

/** A checkout of one commit (GitHub's) has no tags: this one is fetched. */
function ensureTag(tag: string): void {
  try {
    git('rev-parse', '--verify', '--quiet', `refs/tags/${tag}`)
  } catch {
    git(
      'fetch',
      '--no-tags',
      '--depth=1',
      'origin',
      `refs/tags/${tag}:refs/tags/${tag}`,
    )
  }
}

/** How the released versions open Drive: v0.1.102, and those since v0.1.109. */
const DRIVE_CALL =
  /google\.drive\(\{\s*version: 'v3',\s*auth: client,?\s*(rootUrl: DRIVE_ROOT_URL,\s*)?\}\)/

/**
 * The versions before v0.1.128 send their uploads, and v0.1.102 its requests
 * too, to Google whatever address they are given: all of it goes to the
 * stand-in Drive (the server's DRIVE_API_ORIGIN), or nowhere without one, so
 * none ever reaches Google.
 */
function useDriveOrigin(appDir: string): void {
  const file = join(appDir, 'apps/server/src/service/backup/getDriveService.ts')
  const source = readFileSync(file, 'utf8')
  if (!DRIVE_CALL.test(source)) throw new Error(`${file} opens Drive otherwise`)
  const atOrigin = `
function atOrigin(auth: any): drive_v3.Drive {
  const rootUrl = (process.env.DRIVE_API_ORIGIN || 'http://127.0.0.1:9') + '/'
  const drive = google.drive({ version: 'v3', auth, rootUrl })
  for (const name of ['create', 'update'] as const) {
    const send = drive.files[name].bind(drive.files) as any
    drive.files[name] = (params: any, options?: any) =>
      send(params, { ...options, rootUrl })
  }
  return drive
}
`
  writeFileSync(file, source.replace(DRIVE_CALL, 'atOrigin(client)') + atOrigin)
}

/**
 * The app folder of a released version (`0.1.118`), its server as its tag has
 * it, ready to run (ExtraServer's `appDir`). It uses this checkout's
 * installed packages, but its own workspace ones.
 */
export function releasedAppDir(version: string): string {
  const tag = `v${version}`
  ensureTag(tag)
  const dir = makeTempDir(`church-hub-${tag}-`)
  const files = git('ls-tree', '-r', '--name-only', tag, 'app').toString()
  const isThere = (path: string) =>
    files.includes(`\n${path}/`) || files.includes(`\n${path}\n`)
  const tar = git(
    'archive',
    tag,
    ...NEEDED.filter(isThere),
    ':(glob)app/tauri/**/*.json',
  )
  execFileSync('tar', ['-xf', '-', '-C', dir], { input: tar })

  const appDir = join(dir, 'app')
  const modules = join(appDir, 'node_modules')
  const link = (target: string, name: string) => {
    if (existsSync(join(modules, name))) return
    symlinkSync(target, join(modules, name), 'junction')
  }
  mkdirSync(join(modules, '@church-hub'), { recursive: true })
  mkdirSync(join(appDir, 'apps/client/dist'), { recursive: true })
  link(join(appDir, 'apps/server'), 'server')
  link(join(appDir, 'apps/client'), 'client')
  const packages = join(appDir, 'packages')
  for (const folder of existsSync(packages) ? readdirSync(packages) : []) {
    const manifest = readFileSync(
      join(packages, folder, 'package.json'),
      'utf8',
    )
    link(join(packages, folder), JSON.parse(manifest).name)
  }
  for (const name of readdirSync(MODULES_DIR)) {
    if (name !== '@church-hub') link(join(MODULES_DIR, name), name)
  }
  useDriveOrigin(appDir)
  return appDir
}
