import type { Stats } from 'node:fs'

/** Vite's hashed build output: a new build names its files anew. */
const IMMUTABLE = 'public, max-age=31536000, immutable'
/** The page, icons, the manifest: revalidated, so an update shows at once. */
const REVALIDATE = 'no-cache'

/**
 * How a client file may be cached, and its validators: hashed files under
 * `/assets/` for a year, every other file (index.html, icons, the manifest,
 * licenses) revalidated with its ETag on each use, a 304 while unchanged.
 */
export function staticFileHeaders(pathname: string, stats: Stats) {
  return {
    'Cache-Control': pathname.startsWith('/assets/') ? IMMUTABLE : REVALIDATE,
    // Weak: the gzipped copy a network device gets is the same file.
    ETag: `W/"${stats.size.toString(36)}-${Math.floor(stats.mtimeMs).toString(36)}"`,
    'Last-Modified': stats.mtime.toUTCString(),
    Vary: 'Accept-Encoding',
  }
}
