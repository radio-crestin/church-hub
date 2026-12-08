import type { Rollup } from 'vite'

import { SHELL_NAMESPACES } from './src/i18n/shellNamespaces'

/**
 * The app's chunks, grouped so a page takes a few requests, not seventy
 * (each one a round trip on a phone's link):
 * - `texts-en`, `texts-ro`: a language's shell texts (i18n/config.ts).
 * - `app-pages`: the code two or more main pages (songs, a song, the Bible,
 *   a program) use and the router's core does not hold.
 * - `app-icons`: the icons only the app's pages use.
 * Nothing a page of the web app's own (publicApp.tsx: a song's link, a
 * church's page, the sign-in, a shared screen) uses is grouped, so those
 * download what they did. docs/web-app-boot-measurements.md.
 */
const SHELL_TEXTS = new RegExp(
  `/i18n/locales/(en|ro)/(${SHELL_NAMESPACES.join('|')})\\.json$`,
)
const MAIN_PAGES =
  /\/src\/routes\/(songs\/index|songs\/\$songId\/index|bible\/index|schedules\/\$scheduleId)\.tsx\?tsr-split/
const PUBLIC_ENTRY = /\/src\/publicApp\.tsx$/
const ROUTER = /\/src\/router\.tsx$/
const ICON = /\/lucide-react\//

/** What a module takes from another: some exports by name, or all of it. */
type Wanted = string[] | 'all'

interface Named {
  name?: string
  value?: string
}

interface Statement {
  type: string
  source?: { value: string } | null
  declaration?: unknown
  exported?: Named | null
  specifiers?: {
    type: string
    imported?: Named
    local?: Named
    exported?: Named
  }[]
}

const nameOf = (node?: Named | null) => node?.name ?? node?.value ?? 'default'

/** Where an index's export comes from: a module, and its export (or all of it). */
interface Source {
  at: number
  name: string | 'all'
}

interface Imports {
  /** Only imports and re-exports: from it, only what is asked for is used. */
  index: boolean
  /** Its static imports, in Rollup's importedIds order, and what each takes. */
  imports: { id: string; wanted: Wanted }[]
  /** An index's exports by name, and its `export *` sources. */
  provides: Map<string, Source>
  stars: number[]
}

/**
 * A module's static imports and what each takes, read off its AST, whose
 * sources line up with Rollup's importedIds; when they don't, every import
 * counts whole.
 */
function importsOf(info: Rollup.ModuleInfo): Imports {
  const body = (info.ast as { body?: Statement[] } | null)?.body ?? []
  const order = new Map<string, number>()
  const wanted: Wanted[] = []
  const at = (source: string) => {
    if (!order.has(source)) {
      order.set(source, order.size)
      wanted.push([])
    }
    return order.get(source) as number
  }
  const take = (index: number, name: string | 'all') => {
    const current = wanted[index] as Wanted
    if (current === 'all') return
    if (name === 'all') wanted[index] = 'all'
    else current.push(name)
  }
  const imported = new Map<string, Source>()
  const provides = new Map<string, Source>()
  const stars: number[] = []
  let index = body.length > 0
  for (const statement of body) {
    const source = statement.source?.value
    const specifiers = statement.specifiers ?? []
    if (statement.type === 'ImportDeclaration' && source) {
      const from = at(source)
      if (specifiers.length === 0) take(from, 'all')
      for (const specifier of specifiers) {
        const name =
          specifier.type === 'ImportNamespaceSpecifier'
            ? 'all'
            : specifier.type === 'ImportDefaultSpecifier'
              ? 'default'
              : nameOf(specifier.imported)
        imported.set(nameOf(specifier.local), { at: from, name })
      }
    } else if (statement.type === 'ExportAllDeclaration' && source) {
      const from = at(source)
      if (statement.exported) {
        provides.set(nameOf(statement.exported), { at: from, name: 'all' })
        take(from, 'all')
      } else {
        stars.push(from)
      }
    } else if (
      statement.type === 'ExportNamedDeclaration' &&
      !statement.declaration
    ) {
      const from = source === undefined ? undefined : at(source)
      for (const specifier of specifiers) {
        const local = nameOf(specifier.local)
        const origin =
          from === undefined ? imported.get(local) : { at: from, name: local }
        if (origin) provides.set(nameOf(specifier.exported), origin)
        else index = false
        if (from !== undefined) take(from, local)
      }
    } else {
      index = false
    }
  }
  // Named re-exports of imported bindings: the module takes them too.
  for (const { at: from, name } of imported.values()) take(from, name)
  const ids = info.importedIds
  if (order.size !== ids.length) {
    return {
      index: false,
      imports: ids.map((id) => ({ id, wanted: 'all' })),
      provides: new Map(),
      stars: [],
    }
  }
  return {
    index,
    imports: ids.map((id, from) => ({ id, wanted: wanted[from] as Wanted })),
    provides,
    stars,
  }
}

/**
 * The modules `starts` use, following what each import takes through
 * indexes (and dynamic imports too, `dynamic`), short of `stop`.
 */
function used(
  starts: string[],
  moduleInfo: Rollup.GetModuleInfo,
  { dynamic = false, stop = /$^/ } = {},
): Set<string> {
  const whole = new Set<string>()
  const asked = new Map<string, Set<string>>()
  const parsed = new Map<string, Imports>()
  const parse = (id: string): Imports | undefined => {
    const info = moduleInfo(id)
    if (!info) return undefined
    if (!parsed.has(id)) parsed.set(id, importsOf(info))
    return parsed.get(id)
  }
  // Whether `id` exports `name`, its own or through its `export *`s.
  const exportsName = (
    id: string,
    name: string,
    seen = new Set<string>(),
  ): boolean => {
    if (seen.has(id)) return false
    seen.add(id)
    if (moduleInfo(id)?.exports?.includes(name)) return true
    const imports = parse(id)
    if (!imports) return false
    if (imports.provides.has(name)) return true
    return imports.stars.some((star): boolean => {
      const from = imports.imports[star]?.id
      return from !== undefined && exportsName(from, name, seen)
    })
  }
  const queue: [string, Wanted][] = starts.map((id) => [id, 'all'])
  for (let next = queue.pop(); next; next = queue.pop()) {
    const [id, wanted] = next
    if (whole.has(id) || stop.test(id)) continue
    const info = moduleInfo(id)
    const imports = parse(id)
    if (!info || !imports) continue
    const { index, provides, stars } = imports
    if (index && wanted !== 'all') {
      // An index: only the modules that give what was asked for.
      const seen = asked.get(id) ?? new Set<string>()
      asked.set(id, seen)
      for (const name of wanted.filter((asked) => !seen.has(asked))) {
        seen.add(name)
        const origin = provides.get(name)
        if (origin) {
          const from = imports.imports[origin.at]?.id as string
          queue.push([from, origin.name === 'all' ? 'all' : [origin.name]])
          continue
        }
        for (const star of stars) {
          const from = imports.imports[star]?.id as string
          if (exportsName(from, name)) {
            queue.push([from, [name]])
          }
        }
      }
      continue
    }
    whole.add(id)
    for (const { id: from, wanted: take } of imports.imports) {
      queue.push([from, take])
    }
    if (dynamic) {
      for (const from of info.dynamicallyImportedIds) queue.push([from, 'all'])
    }
  }
  return new Set([...whole, ...asked.keys()])
}

interface Reach {
  /** What the web app's own pages use: the entry and what it loads, up to the app's router. */
  publicPages: Set<string>
  /** The router's core: what every page of the app loads first. */
  core: Set<string>
  /** How many main pages use each module. */
  mainPages: Map<string, number>
}

function reachOf(moduleIds: string[], moduleInfo: Rollup.GetModuleInfo): Reach {
  const matching = (pattern: RegExp) =>
    moduleIds.filter((id) => pattern.test(id))
  const mainPages = new Map<string, number>()
  for (const page of matching(MAIN_PAGES)) {
    for (const id of used([page], moduleInfo)) {
      mainPages.set(id, (mainPages.get(id) ?? 0) + 1)
    }
  }
  return {
    publicPages: used(matching(PUBLIC_ENTRY), moduleInfo, {
      dynamic: true,
      stop: ROUTER,
    }),
    core: used(matching(ROUTER), moduleInfo),
    mainPages,
  }
}

/** The build's `manualChunks`: one per build, as it reads that build's graph. */
export function appChunks(): Rollup.GetManualChunk {
  let reach: Reach | undefined
  return (id, { getModuleIds, getModuleInfo }) => {
    const language = SHELL_TEXTS.exec(id)?.[1]
    if (language) return `texts-${language}`
    reach ??= reachOf([...getModuleIds()], getModuleInfo)
    if (reach.publicPages.has(id) || reach.core.has(id)) return null
    if (!getModuleInfo(id)?.isIncluded) return null
    if (ICON.test(id)) return 'app-icons'
    if ((reach.mainPages.get(id) ?? 0) >= 2) return 'app-pages'
    return null
  }
}
