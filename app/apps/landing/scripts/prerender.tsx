#!/usr/bin/env bun
/**
 * Writes the landing page as static files, after `vite build` made its
 * script and stylesheet: one HTML page per language, the screenshots and OG
 * images under hashed names, robots.txt, sitemap.xml and the favicons.
 *
 * The latest release is baked in from GitHub (GITHUB_TOKEN raises the rate
 * limit); LANDING_RELEASES_FILE reads a saved releases JSON instead (tests).
 * The page refreshes it in the browser, so a build without GitHub still works.
 */
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'

import { STRINGS } from '../src/i18n/strings'
import { LandingDocument, type PageAssets } from '../src/pages/LandingDocument'
import { fetchReleases } from '../src/release/fetchReleases'
import {
  type Downloads,
  type GitHubRelease,
  pickDownloads,
} from '../src/release/pickDownloads'
import {
  ASSETS_DIR,
  LOCALES,
  type Locale,
  pagePath,
  pageUrl,
} from '../src/site'

const ROOT = join(import.meta.dir, '..')
const DIST = process.env.LANDING_OUT_DIR ?? join(ROOT, 'dist')
const ASSET_SOURCES = join(ROOT, 'src/assets')
const CLIENT_PUBLIC = join(ROOT, '../client/public')
const FAVICONS = [
  'favicon.ico',
  'favicon-16x16.png',
  'favicon-32x32.png',
  'apple-touch-icon.png',
]

interface ManifestChunk {
  file: string
  css?: string[]
  assets?: string[]
}

function readManifest() {
  const path = join(DIST, '.vite/manifest.json')
  const manifest: Record<string, ManifestChunk> = JSON.parse(
    readFileSync(path, 'utf8'),
  )
  rmSync(join(DIST, '.vite'), { recursive: true })
  const entry = manifest['src/client/main.ts']
  if (!entry) throw new Error('vite manifest has no src/client/main.ts entry')
  return entry
}

async function loadReleases(): Promise<GitHubRelease[]> {
  const file = process.env.LANDING_RELEASES_FILE
  if (file) return JSON.parse(readFileSync(file, 'utf8'))
  try {
    return await fetchReleases(process.env.GITHUB_TOKEN)
  } catch (error) {
    process.stderr.write(
      `⚠ no release baked in (${error}): the page links to GitHub's releases until the browser fetches them\n`,
    )
    return []
  }
}

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? listFiles(join(dir, entry.name))
      : [join(dir, entry.name)],
  )
}

/** A path relative to `from`, with `/` between its parts on every OS (Windows gives `\`). */
function urlPathFrom(from: string, file: string): string {
  return relative(from, file).split(sep).join('/')
}

/** Copies src/assets under content-hashed names; returns path → URL. */
function publishAssets() {
  const urls = new Map<string, string>()
  for (const file of listFiles(ASSET_SOURCES)) {
    const body = readFileSync(file)
    const hash = createHash('sha256').update(body).digest('hex').slice(0, 10)
    const path = urlPathFrom(ASSET_SOURCES, file)
    const name = `${basename(path, extname(path))}-${hash}${extname(path)}`
    const target = join(DIST, ASSETS_DIR, dirname(path), name)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, body)
    urls.set(path, `/${urlPathFrom(DIST, target)}`)
  }
  return (path: string) => {
    const url = urls.get(path)
    if (!url) throw new Error(`no asset src/assets/${path}`)
    return url
  }
}

/** The first viewport's fonts (the slide's and the page's), for <link rel="preload">. */
function preloadFonts(entry: ManifestChunk, locale: Locale) {
  // Romanian needs latin-ext too: ă â î ș ț.
  const subsets = locale === 'ro' ? ['latin', 'latin-ext'] : ['latin']
  const wanted = subsets.flatMap((subset) => [
    `fira-sans-${subset}-600-normal-`,
    `inter-${subset}-wght-normal-`,
  ])
  return (entry.assets ?? [])
    .filter(
      (file) =>
        file.endsWith('.woff2') &&
        wanted.some((prefix) => basename(file).startsWith(prefix)),
    )
    .map((file) => `/${file}`)
}

function writePage(
  locale: Locale,
  downloads: Downloads,
  asset: (path: string) => string,
  entry: ManifestChunk,
) {
  const assets: PageAssets = {
    css: (entry.css ?? []).map((file) => `/${file}`),
    script: `/${entry.file}`,
    preloadFonts: preloadFonts(entry, locale),
    ogImage: asset(`og/og-${locale}.png`),
  }
  const html = renderToStaticMarkup(
    <LandingDocument
      page={{ locale, strings: STRINGS[locale], downloads, asset }}
      assets={assets}
    />,
  )
  const target = join(DIST, pagePath(locale), 'index.html')
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, `<!doctype html>${html}`)
}

function writeSeoFiles() {
  const alternates = LOCALES.map(
    (locale) =>
      `    <xhtml:link rel="alternate" hreflang="${locale}" href="${pageUrl(locale)}"/>`,
  ).join('\n')
  const urls = LOCALES.map(
    (locale) =>
      `  <url>\n    <loc>${pageUrl(locale)}</loc>\n${alternates}\n  </url>`,
  ).join('\n')
  writeFileSync(
    join(DIST, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`,
  )
  writeFileSync(
    join(DIST, 'robots.txt'),
    `User-agent: *\nAllow: /\n\nSitemap: ${pageUrl('ro')}sitemap.xml\n`,
  )
  for (const icon of FAVICONS) {
    copyFileSync(join(CLIENT_PUBLIC, icon), join(DIST, icon))
  }
}

const entry = readManifest()
const downloads = pickDownloads(await loadReleases())
const asset = publishAssets()
for (const locale of LOCALES) writePage(locale, downloads, asset, entry)
writeSeoFiles()
process.stdout.write(
  `✓ landing page: ${LOCALES.map(pagePath).join(', ')} (release ${downloads.latest?.version ?? 'none'})\n`,
)
