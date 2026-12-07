import { existsSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'

import { gzippedFile } from './static-files/gzippedFile'
import { staticFileHeaders } from './static-files/staticFileHeaders'
import { isLoopbackHostname } from '../middleware/origins'

// Vite dev server port - configurable via VITE_DEV_PORT env var
// Default: 8086, but can be changed for worktrees to avoid port conflicts
const VITE_DEV_PORT = process.env['VITE_DEV_PORT'] ?? '8086'

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain',
  '.xml': 'application/xml',
  '.pdf': 'application/pdf',
}

/**
 * Serves static files from the client dist directory, with HTTP caching
 * (staticFileHeaders: hashed assets a year, the rest revalidated, a 304
 * while unchanged) and gzip for devices on the network (gzippedFile; the
 * desktop app on this computer gets the files as they are, nothing to save).
 * Implements SPA fallback - serves index.html for non-file routes
 */
export async function serveStaticFile(
  url: URL,
  distPath: string,
  requestHeaders: Headers,
): Promise<Response | null> {
  // Normalize the pathname
  const safePath = url.pathname.replace(/\.\./g, '')

  // Try exact file match
  const filePath = join(distPath, safePath)
  if (existsSync(filePath) && statSync(filePath).isFile()) {
    return serveFile(filePath, safePath, url, requestHeaders)
  }

  // SPA fallback: serve index.html for non-file routes
  const indexPath = join(distPath, 'index.html')
  if (existsSync(indexPath)) {
    return serveFile(indexPath, '/index.html', url, requestHeaders)
  }

  return null
}

async function serveFile(
  filePath: string,
  pathname: string,
  url: URL,
  requestHeaders: Headers,
): Promise<Response> {
  const stats = statSync(filePath)
  const ext = extname(filePath).toLowerCase()
  const headers = {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    ...staticFileHeaders(pathname, stats),
  }
  const ifNoneMatch = requestHeaders.get('If-None-Match') ?? ''
  if (ifNoneMatch.split(',').some((tag) => tag.trim() === headers.ETag)) {
    return new Response(null, { status: 304, headers })
  }
  const gzipped =
    !isLoopbackHostname(url.hostname) &&
    /\bgzip\b/.test(requestHeaders.get('Accept-Encoding') ?? '')
      ? await gzippedFile(filePath, ext, stats)
      : null
  if (gzipped) {
    return new Response(gzipped, {
      headers: { ...headers, 'Content-Encoding': 'gzip' },
    })
  }
  return new Response(Bun.file(filePath), { headers })
}

/**
 * Proxies requests to the Vite dev server in development mode
 * This allows accessing the app via port 3000 in dev, same as production
 */
export async function proxyToVite(req: Request): Promise<Response> {
  const url = new URL(req.url)
  const viteUrl = `http://localhost:${VITE_DEV_PORT}${url.pathname}${url.search}`

  try {
    const proxyReq = new Request(viteUrl, {
      method: req.method,
      headers: req.headers,
      body: req.body,
      redirect: 'manual',
    })

    const response = await fetch(proxyReq)

    // Clone response with modified headers for CORS
    const headers = new Headers(response.headers)

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    })
  } catch (_error) {
    // Vite server not running or unreachable
    return new Response(
      `Vite dev server not reachable at localhost:${VITE_DEV_PORT}. Make sure it's running.`,
      { status: 502 },
    )
  }
}
