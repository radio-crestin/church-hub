/** biome-ignore-all lint/suspicious/noConsole: release script output */
/**
 * Every `@rpath/` library a native file in the .app loads must resolve
 * through one of that file's LC_RPATHs, or dyld refuses to start it. The
 * v0.1.108 and v0.1.109 Intel builds did not open at all: linked for macOS
 * 10.13 against Xcode 27.3's SDK, whose CoreMedia.tbd names CoreMedia
 * `@rpath/libswiftCoreMedia.dylib` for targets before 10.14.4, they loaded it
 * with no LC_RPATH to find it by (T-311). The sidecar smoke run never starts
 * the app's own binary, so this stops the release first.
 *
 * Usage, on a Mac: bun scripts/release/verifyRpathLoads.ts <App>.app
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

import { filesUnder } from '../../apps/server/scripts/check-bundle-archs'
import { nativeArchs } from '../../apps/server/src/utils/nativeArch'

/** Libraries dyld finds in its shared cache, not on disk, since macOS 11. */
const SYSTEM_PREFIXES = ['/usr/lib/', '/System/Library/']
const LOAD_COMMANDS = new Set([
  'LC_LOAD_DYLIB',
  'LC_LOAD_WEAK_DYLIB',
  'LC_REEXPORT_DYLIB',
  'LC_LAZY_LOAD_DYLIB',
  'LC_LOAD_UPWARD_DYLIB',
])

type Slice = { arch: string; loads: string[]; rpaths: string[] }

/** Each architecture's dylib loads and LC_RPATHs, as `otool -l` lists them. */
function slices(file: string, thinArch: string): Slice[] {
  const output = execFileSync('otool', ['-arch', 'all', '-l', file], {
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 60_000,
    maxBuffer: 64 * 1024 * 1024,
  }).toString()
  const result: Slice[] = []
  let slice: Slice = { arch: thinArch, loads: [], rpaths: [] }
  let command = ''
  for (const line of output.split('\n')) {
    const arch = line.match(/\(architecture (\S+)\):$/)
    if (arch?.[1]) {
      slice = { arch: arch[1], loads: [], rpaths: [] }
      result.push(slice)
      continue
    }
    if (result.length === 0) result.push(slice)
    const cmd = line.match(/^\s*cmd (\S+)/)
    if (cmd?.[1]) command = cmd[1]
    const value = line.match(/^\s*(?:name|path) (.+) \(offset \d+\)$/)?.[1]
    if (!value) continue
    if (command === 'LC_RPATH') slice.rpaths.push(value)
    else if (LOAD_COMMANDS.has(command)) slice.loads.push(value)
  }
  return result
}

/** Whether dyld finds `@rpath/<rest>` through one of these rpaths. */
function resolves(
  rest: string,
  rpaths: string[],
  file: string,
  executableDir: string,
): boolean {
  return rpaths.some((rpath) => {
    const path = join(
      rpath
        .replace('@executable_path', executableDir)
        .replace('@loader_path', dirname(file)),
      rest,
    )
    return (
      SYSTEM_PREFIXES.some((prefix) => path.startsWith(prefix)) ||
      existsSync(path)
    )
  })
}

/** "<file> (<arch>): <load>" for each `@rpath/` load nothing resolves. */
export function unresolvedRpathLoads(app: string): string[] {
  const executableDir = join(app, 'Contents', 'MacOS')
  return filesUnder(app)
    .flatMap((file) => {
      const archs = nativeArchs(file)
      return archs ? [{ file, arch: archs.join('+') }] : []
    })
    .flatMap(({ file, arch: thinArch }) =>
      slices(file, thinArch).flatMap(({ arch, loads, rpaths }) =>
        loads
          .filter((load) => load.startsWith('@rpath/'))
          .filter(
            (load) =>
              !resolves(
                load.slice('@rpath/'.length),
                rpaths,
                file,
                executableDir,
              ),
          )
          .map(
            (load) =>
              `${relative(app, file)} (${arch}): ${load}, LC_RPATHs: ${rpaths.join(', ') || 'none'}`,
          ),
      ),
    )
}

export function verifyRpathLoads(app: string): void {
  const unresolved = unresolvedRpathLoads(app)
  if (unresolved.length > 0) {
    throw new Error(
      `dyld cannot load what these files need, so the app would not open:\n  ${unresolved.join('\n  ')}`,
    )
  }
  console.log(`Every @rpath/ library in ${app} resolves through an LC_RPATH.`)
}

if (import.meta.main) {
  const app = process.argv[2]
  if (!app) throw new Error('Usage: bun verifyRpathLoads.ts <App>.app')
  verifyRpathLoads(app)
}
