import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http'
import {
  createSecureServer,
  type Http2SecureServer,
  type Http2ServerRequest,
  type Http2ServerResponse,
} from 'node:http2'
import type { AddressInfo } from 'node:net'
import { extname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

import { fileInside } from './file-inside'
import { forwardRequest } from './forward-request'
import { selfSignedCert } from './self-signed-cert'
import { makeTempDir, removeTempDir } from './temp-dir'
import { securityHeaders } from '../../deploy/securityHeaders'
import { PUBLIC_APP_URL, SYNC_SERVICE_PORT } from '../../playwright.config'

const CLIENT_DIR = fileURLToPath(new URL('../..', import.meta.url))
const BUILD_TIMEOUT_MS = 300_000
/** The landing page's demo, which the hub's pages may frame (nginx.conf). */
const DEMO_PAGES = /^\/demo(\/screen)?\/?$/
const EMBED_PAGES = /^\/embed\/[^/]+\/?$/
/** The app-link files: JSON, extensionless or not, never the app (nginx.conf). */
const WELL_KNOWN = /^\/\.well-known\//

/** Hashed build output, cached as nginx.conf has it served. */
const IMMUTABLE = 'public, max-age=31536000, immutable'

/** The browser server's worker script, as Vite names it. */
const SERVER_WORKER = /^\/assets\/browserServer\.worker-[^/]+\.js$/

/** A module's first lines that move its `Date` by `offsetMs`. */
const clockMovedBy = (offsetMs: number) =>
  `{const R=Date;class D extends R{constructor(...a){if(a.length)super(...a);else super(R.now()+${offsetMs})}static now(){return R.now()+${offsetMs}}}globalThis.Date=D}\n`

/** What nginx gzips (gzip_types and gzip_min_length in deploy/nginx.conf). */
const GZIPPED_TYPES =
  /^(text\/|application\/(json|manifest\+json|wasm)|image\/svg)/
const GZIP_MIN_BYTES = 1024

/**
 * This worker's build, made once: it is the whole app with the browser
 * server (a minute), and in a folder of its own, so workers building at
 * the same time never write over each other.
 */
let distDir: string | undefined

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  // sqlite-wasm compiles it while it downloads only when served as wasm.
  '.wasm': 'application/wasm',
  // The built-in themes' photos and videos (assets/theme-backgrounds/).
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  // The sample hymns (public/sample-hymns), which the demo plays.
  '.mp3': 'audio/mpeg',
}

/** A `bytes=a-b` range of a body this long, as nginx answers it; else null. */
function byteRange(header: string | undefined, size: number) {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/)
  if (!match || (!match[1] && !match[2])) return null
  const start = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]))
  const end =
    match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
  return start <= end ? { start, end } : null
}

/**
 * The public web app (T-168) as its nginx serves it: `bun run
 * build:public`, static files, and index.html for any other path (the
 * SPA fallback), every answer with production's security headers (CSP)
 * and its hashed assets cached for good, as nginx.conf serves them,
 * plus plain http to this machine, where the spec's services listen
 * (production's are https); the demo's pages with the demo's.
 * Built against the spec's sync service, its default. Given `backendUrl`,
 * it is the hub: `/api/…` and `/cdn/…` go to that backend, as the hub's
 * ingress sends them (`/api` taken off the path).
 */
export class PublicAppServer {
  readonly url = PUBLIC_APP_URL
  /** Gzips answers as nginx does: what a phone downloads (boot measurements). */
  gzip = false
  /**
   * Moves the clock of the browser servers started from now on (their
   * worker's `Date`) by this much, e.g. into the past: what a phone shows
   * is then stamped that long ago. Their script is served uncached while
   * it is set, so a phone started after it is unset runs on time.
   */
  serverClockOffsetMs = 0
  /**
   * Also serves it over https with HTTP/2, as the hub does, at `secureUrl`
   * (a port of its own; a self-signed certificate the browser must accept).
   */
  tls = false
  /** The https address, once started with `tls`. */
  secureUrl = ''
  private server: Server | undefined
  private secureServer: Http2SecureServer | undefined
  private readonly gzipped = new Map<string, Buffer>()

  constructor(private readonly backendUrl?: string) {}

  private build(): string {
    if (distDir) return distDir
    const outDir = makeTempDir('church-hub-public-app-')
    const result = spawnSync(
      process.platform === 'win32' ? 'bun.exe' : 'bun',
      // The manifest maps the build's chunks to their sources (chunkPath).
      ['run', 'build:public', '--outDir', outDir, '--manifest'],
      {
        cwd: CLIENT_DIR,
        stdio: 'pipe',
        timeout: BUILD_TIMEOUT_MS,
        env: {
          ...process.env,
          VITE_SYNC_SERVICE_URL: `http://127.0.0.1:${SYNC_SERVICE_PORT}`,
        },
      },
    )
    if (result.status !== 0) {
      throw new Error(
        `build:public failed:\n${result.stdout?.toString()}\n${result.stderr?.toString()}`,
      )
    }
    distDir = outDir
    process.once('exit', () => removeTempDir(outDir))
    return outDir
  }

  async start(): Promise<void> {
    const dist = this.build()
    const indexHtml = await readFile(join(dist, 'index.html'), 'utf8')
    const ownServices = ['http://127.0.0.1:*', 'http://localhost:*']
    const appHeaders = securityHeaders(indexHtml, ownServices)
    const demoHeaders = securityHeaders(indexHtml, ownServices, "'self'")
    const embedHeaders = securityHeaders(indexHtml, ownServices, '*')
    const serve = async (
      req: IncomingMessage | Http2ServerRequest,
      res: ServerResponse | Http2ServerResponse,
    ) => {
      if (this.backendUrl && /^\/(api|cdn)\//.test(req.url ?? '')) {
        req.url = req.url?.replace(/^\/api\//, '/')
        // The hub's backend is reached over plain http only (no `tls`).
        await forwardRequest(
          this.backendUrl,
          req as IncomingMessage,
          res as ServerResponse,
        )
        return
      }
      // A URL path: POSIX on every OS, so its `/` stays `/` on Windows too.
      const path = posix.normalize(
        decodeURIComponent(req.url ?? '/').split('?')[0],
      )
      const headers = DEMO_PAGES.test(path)
        ? demoHeaders
        : EMBED_PAGES.test(path)
          ? embedHeaders
          : appHeaders
      const wellKnown = WELL_KNOWN.test(path)
      // Any path that isn't a file is the app's (the SPA fallback).
      const file = fileInside(
        dist,
        extname(path) || wellKnown ? path : 'index.html',
      )
      try {
        if (!file) throw new Error(`${path} is outside the build`)
        const moved = this.serverClockOffsetMs !== 0 && SERVER_WORKER.test(path)
        const body = moved
          ? Buffer.concat([
              Buffer.from(clockMovedBy(this.serverClockOffsetMs)),
              await readFile(file),
            ])
          : await readFile(file)
        const type = wellKnown
          ? 'application/json'
          : (TYPES[extname(file)] ?? 'application/octet-stream')
        const gzip =
          !moved &&
          this.gzip &&
          GZIPPED_TYPES.test(type) &&
          body.length >= GZIP_MIN_BYTES &&
          /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')
        const range =
          gzip || moved ? null : byteRange(req.headers.range, body.length)
        if (range) {
          res
            .writeHead(206, {
              ...headers,
              'Content-Type': type,
              'Accept-Ranges': 'bytes',
              'Content-Range': `bytes ${range.start}-${range.end}/${body.length}`,
            })
            .end(body.subarray(range.start, range.end + 1))
          return
        }
        res
          .writeHead(200, {
            ...headers,
            'Content-Type': type,
            ...(path.startsWith('/assets/') && {
              'Cache-Control': moved ? 'no-store' : IMMUTABLE,
            }),
            ...(gzip && {
              'Content-Encoding': 'gzip',
              Vary: 'Accept-Encoding',
            }),
          })
          .end(gzip ? this.gzippedOf(file, body) : body)
      } catch {
        res.writeHead(404, headers).end()
      }
    }
    const server = createServer(serve)
    this.server = server
    const { port } = new URL(this.url)
    await new Promise<void>((resolve) =>
      server.listen(Number(port), '127.0.0.1', resolve),
    )
    if (!this.tls) return
    const secure = createSecureServer(
      { ...selfSignedCert(), allowHTTP1: true },
      serve,
    )
    this.secureServer = secure
    await new Promise<void>((resolve) => secure.listen(0, '127.0.0.1', resolve))
    this.secureUrl = `https://127.0.0.1:${(secure.address() as AddressInfo).port}`
  }

  /**
   * Where the build put a chunk, read off Vite's manifest: by its source
   * (`src/…`, a package's file) or its name (`router`).
   */
  async chunkPath(sourceOrName: string): Promise<string> {
    const manifest = JSON.parse(
      await readFile(join(this.build(), '.vite', 'manifest.json'), 'utf8'),
    ) as Record<string, { file: string; name?: string }>
    const chunk = Object.entries(manifest).find(
      ([key, { name }]) => key.endsWith(sourceOrName) || name === sourceOrName,
    )?.[1]
    if (!chunk) throw new Error(`No chunk ${sourceOrName} in the build`)
    return `/${chunk.file}`
  }

  private gzippedOf(file: string, body: Buffer): Buffer {
    const kept = this.gzipped.get(file)
    if (kept) return kept
    const zipped = gzipSync(body)
    this.gzipped.set(file, zipped)
    return zipped
  }

  /** Stops it; nothing to do when it never started (a failed build). */
  async stop(): Promise<void> {
    const { server, secureServer } = this
    this.server = undefined
    this.secureServer = undefined
    if (!server) return
    server.closeAllConnections()
    await Promise.all([
      new Promise<void>((resolve) => server.close(() => resolve())),
      secureServer &&
        new Promise<void>((resolve) => secureServer.close(() => resolve())),
    ])
  }
}
