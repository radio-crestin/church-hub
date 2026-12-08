/**
 * The public web app's download sizes (`bun run build:public` first): its
 * entry script and stylesheet, its largest files, and what its service
 * worker precaches, on the wire (gzipped where nginx gzips, nginx.conf).
 * Report-only; `--budget <KB>` fails when the entry script's gzip is over
 * that. How to read it: docs/web-app-boot-measurements.md.
 *
 *   bun run size:public [distDir] [--budget <KB>]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { gzipSync } from 'node:zlib'

/** What nginx gzips (gzip_types in deploy/nginx.conf). */
const GZIPPED = new Set([
  '.js',
  '.css',
  '.html',
  '.json',
  '.svg',
  '.webmanifest',
  '.wasm',
])
const LARGEST_SHOWN = 10

interface FileSize {
  path: string
  raw: number
  wire: number
}

function sizeOf(dist: string, path: string): FileSize {
  const body = readFileSync(join(dist, path))
  const wire = GZIPPED.has(extname(path)) ? gzipSync(body).length : body.length
  return { path, raw: body.length, wire }
}

function filesIn(dir: string, root = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory()
      ? filesIn(path, root)
      : [path.slice(root.length + 1)]
  })
}

/** The entry script and stylesheet index.html loads before anything else. */
function entryFiles(dist: string): { script: string; style: string | null } {
  const html = readFileSync(join(dist, 'index.html'), 'utf8')
  const script = html.match(/<script type="module"[^>]*src="\/?([^"]+)"/)?.[1]
  if (!script) throw new Error('index.html loads no module script')
  const style = html.match(/<link rel="stylesheet"[^>]*href="\/?([^"]+)"/)?.[1]
  return { script, style: style ?? null }
}

/** The files sw.js precaches (its precacheAndRoute list). */
function precachedFiles(dist: string): string[] {
  const sw = readFileSync(join(dist, 'sw.js'), 'utf8')
  return [...sw.matchAll(/\{url:"([^"]+)",revision:/g)].map(
    (match) => match[1] as string,
  )
}

const print = (text: string) => process.stdout.write(`${text}\n`)
const kB = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`.padStart(11)
const line = ({ path, raw, wire }: FileSize) =>
  `${kB(wire)} wire ${kB(raw)} raw  ${path}`

function budgetArg(args: string[]): number | null {
  const at = args.indexOf('--budget')
  if (at === -1) return null
  const budget = Number(args[at + 1])
  if (!Number.isFinite(budget) || budget <= 0) {
    throw new Error('--budget needs the entry script’s gzip limit in KB')
  }
  return budget
}

function main(args: string[]): number {
  const budget = budgetArg(args)
  const dist =
    args.find(
      (arg, i) => !arg.startsWith('--') && args[i - 1] !== '--budget',
    ) ?? 'dist-public'
  const entry = entryFiles(dist)
  const script = sizeOf(dist, entry.script)
  const all = filesIn(join(dist, 'assets')).map((path) =>
    sizeOf(dist, `assets/${path}`),
  )
  const largest = all.sort((a, b) => b.wire - a.wire).slice(0, LARGEST_SHOWN)
  const precached = precachedFiles(dist).map((path) => sizeOf(dist, path))
  const sum = (files: FileSize[], key: 'raw' | 'wire') =>
    files.reduce((total, file) => total + file[key], 0)

  print(`Public web app: ${dist}\n\nEntry (before anything shows)`)
  print(line(script))
  if (entry.style) print(line(sizeOf(dist, entry.style)))
  print(`\nLargest files`)
  for (const file of largest) print(line(file))
  print(
    `\nPrecache (sw.js): ${precached.length} files, ${kB(sum(precached, 'wire')).trim()} wire, ${kB(sum(precached, 'raw')).trim()} raw`,
  )
  if (budget === null) return 0
  const over = script.wire / 1024 > budget
  print(
    `\nBudget: entry ${kB(script.wire).trim()} gz of ${budget} KB: ${over ? 'OVER' : 'ok'}`,
  )
  return over ? 1 : 0
}

process.exit(main(process.argv.slice(2)))
