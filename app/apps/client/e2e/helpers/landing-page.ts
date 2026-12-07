import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

import { freePort } from './free-port'
import { makeTempDir, removeTempDir } from './temp-dir'
import { securityHeaders } from '../../../landing/deploy/securityHeaders'

const LANDING_DIR = fileURLToPath(new URL('../../../landing', import.meta.url))
/** The releases the build bakes in: no call to GitHub from the test. */
export const LANDING_RELEASES_FILE = fileURLToPath(
  new URL('../fixtures/landing-releases.json', import.meta.url),
)
const BUILD_TIMEOUT_MS = 120_000

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}

/**
 * The landing page (app/apps/landing) as the host serves it: `bun run
 * build` into a folder of its own, static files, `/` and `/en/` their
 * index.html, nothing else; every answer with production's security
 * headers (CSP).
 */
export class LandingServer {
  url = ''
  private server: Server | undefined
  private dist: string | undefined

  private build(): string {
    const outDir = makeTempDir('church-hub-landing-')
    const result = spawnSync(
      process.platform === 'win32' ? 'bun.exe' : 'bun',
      ['run', 'build'],
      {
        cwd: LANDING_DIR,
        stdio: 'pipe',
        timeout: BUILD_TIMEOUT_MS,
        env: {
          ...process.env,
          LANDING_OUT_DIR: outDir,
          LANDING_RELEASES_FILE,
        },
      },
    )
    if (result.status !== 0) {
      removeTempDir(outDir)
      throw new Error(
        `landing build failed:\n${result.stdout?.toString()}\n${result.stderr?.toString()}`,
      )
    }
    return outDir
  }

  async start(): Promise<void> {
    const dist = this.build()
    this.dist = dist
    const headers = securityHeaders(
      (
        await Promise.all(
          ['index.html', 'en/index.html'].map((page) =>
            readFile(join(dist, page), 'utf8'),
          ),
        )
      ).join('\n'),
    )
    this.server = createServer(async (req, res) => {
      const path = normalize(decodeURIComponent(req.url ?? '/').split('?')[0])
      const file = join(dist, path.endsWith('/') ? `${path}index.html` : path)
      try {
        const body = await readFile(file)
        const type = TYPES[extname(file)] ?? 'application/octet-stream'
        res.writeHead(200, { ...headers, 'Content-Type': type }).end(body)
      } catch {
        res.writeHead(404, headers).end()
      }
    })
    const port = await freePort()
    await new Promise<void>((resolve) =>
      this.server?.listen(port, '127.0.0.1', resolve),
    )
    this.url = `http://127.0.0.1:${port}`
  }

  async stop(): Promise<void> {
    const server = this.server
    this.server = undefined
    if (server) {
      server.closeAllConnections()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
    if (this.dist) removeTempDir(this.dist)
    this.dist = undefined
  }
}
