import type { Stats } from 'node:fs'

import { APP_WEBVIEW_ORIGINS } from '../../middleware/origins/isAppWebviewOrigin'

/** Vite's hashed build output: a new build names its files anew. */
const IMMUTABLE = 'public, max-age=31536000, immutable'
/** The page, icons, the manifest: revalidated, so an update shows at once. */
const REVALIDATE = 'no-cache'
/**
 * Who may show the app in a frame: itself, its own webviews and pages on this
 * computer. Another site could lay it under what the operator clicks.
 */
const FRAMED_BY = `frame-ancestors 'self' ${APP_WEBVIEW_ORIGINS.join(' ')} http://localhost:* http://127.0.0.1:*`

/**
 * How a client file may be cached, and its validators: hashed files under
 * `/assets/` for a year, every other file (index.html, icons, the manifest,
 * licenses) revalidated with its ETag on each use, a 304 while unchanged.
 * The page also says who may frame it.
 */
export function staticFileHeaders(pathname: string, stats: Stats) {
  return {
    'Cache-Control': pathname.startsWith('/assets/') ? IMMUTABLE : REVALIDATE,
    // Weak: the gzipped copy a network device gets is the same file.
    ETag: `W/"${stats.size.toString(36)}-${Math.floor(stats.mtimeMs).toString(36)}"`,
    'Last-Modified': stats.mtime.toUTCString(),
    Vary: 'Accept-Encoding',
    ...(pathname.endsWith('.html') && { 'Content-Security-Policy': FRAMED_BY }),
  }
}
