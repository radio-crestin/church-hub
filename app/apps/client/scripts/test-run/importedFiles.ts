import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'

import { CLIENT_DIR, REPO_ROOT } from './repoPaths'

const IMPORT =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s+['"]([^'"]+)['"]/gm
const EXTENSIONS = ['', '.ts', '.tsx', '.js', '/index.ts', '/index.tsx']
const PACKAGES_DIR = `${REPO_ROOT}app/packages/`

/** A specifier's file in the repo, or nothing for a package from node_modules. */
function resolve(specifier: string, fromFile: string): string | undefined {
  const base = specifier.startsWith('.')
    ? join(dirname(fromFile), specifier)
    : specifier.startsWith('~/')
      ? join(CLIENT_DIR, 'src', specifier.slice(2))
      : specifier.startsWith('@church-hub/')
        ? join(
            PACKAGES_DIR,
            specifier.slice(12).split('/')[0] ?? '',
            'src/index.ts',
          )
        : undefined
  if (!base) return undefined
  for (const extension of EXTENSIONS) {
    const file = normalize(base.replace(/\.js$/, '') + extension)
    if (existsSync(file) && statSync(file).isFile())
      return file.split('\\').join('/')
  }
  return undefined
}

/**
 * Every repo file `entry` reaches through its imports (relative, `~/` and
 * `@church-hub/*`), itself included, as absolute paths. `known` caches each
 * file's direct imports across calls.
 */
export function importedFiles(
  entry: string,
  known: Map<string, string[]>,
): Set<string> {
  const reached = new Set<string>()
  const pending = [entry]
  while (pending.length > 0) {
    const file = pending.pop() as string
    if (reached.has(file)) continue
    reached.add(file)
    if (!/\.(ts|tsx|js|mjs)$/.test(file)) continue
    let imports = known.get(file)
    if (!imports) {
      const source = readFileSync(file, 'utf8')
      imports = [...source.matchAll(IMPORT)]
        .map((match) => resolve(match[1] ?? match[2] ?? match[3] ?? '', file))
        .filter((found): found is string => !!found)
      known.set(file, imports)
    }
    pending.push(...imports)
  }
  return reached
}
