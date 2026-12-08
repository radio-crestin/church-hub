#!/usr/bin/env bun
/**
 * Serves dist/ the way the host should: pages revalidated on every visit,
 * the hashed files under /landing/ cached for a year, gzip as nginx does.
 *
 *   PORT=4173 bun scripts/serve.ts   (LANDING_OUT_DIR: serve another build)
 */
import { join, posix } from 'node:path'

import { ASSETS_DIR } from '../src/site'

const DIST = process.env.LANDING_OUT_DIR ?? join(import.meta.dir, '../dist')
const port = Number(process.env.PORT ?? 4173)
const IMMUTABLE = 'public, max-age=31536000, immutable'
const COMPRESSIBLE = /\.(html|css|js|xml|txt|svg)$/

/** `/` and `/en/` are their index.html; `/en` redirects to `/en/`. */
function filePath(pathname: string) {
  // A URL path: POSIX on every OS, so its `/` stays `/` on Windows too.
  const path = posix.normalize(decodeURIComponent(pathname))
  return path.endsWith('/') ? `${path}index.html` : path
}

Bun.serve({
  port,
  async fetch(request) {
    const { pathname } = new URL(request.url)
    const path = filePath(pathname)
    if (path.includes('..')) return new Response('Bad request', { status: 400 })
    const file = Bun.file(join(DIST, path))
    if (!(await file.exists())) {
      const index = Bun.file(join(DIST, path, 'index.html'))
      if (await index.exists()) {
        return Response.redirect(`${pathname}/`, 301)
      }
      return new Response('Not found', { status: 404 })
    }
    const headers = new Headers({
      'Content-Type': file.type,
      'Cache-Control': path.startsWith(`/${ASSETS_DIR}/`)
        ? IMMUTABLE
        : 'no-cache',
    })
    const gzip =
      COMPRESSIBLE.test(path) &&
      request.headers.get('Accept-Encoding')?.includes('gzip')
    if (!gzip) return new Response(file, { headers })
    headers.set('Content-Encoding', 'gzip')
    headers.set('Vary', 'Accept-Encoding')
    return new Response(Bun.gzipSync(await file.bytes()), { headers })
  },
})
process.stdout.write(`landing page on http://localhost:${port}/\n`)
