import { readdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, posix } from 'node:path'

import { fileInside } from './file-inside'
import { sharedBuild } from './shared-build'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  // sqlite-wasm compiles it while it downloads only when served as wasm.
  '.wasm': 'application/wasm',
}

/**
 * The phone app's client (`bun run build:phone`) as its webview loads it:
 * static files, and index.html for any other path (Tauri's fallback). Its
 * first screen, browse and demo need nothing else: the demo's server runs
 * in the page, and what they read online the specs intercept.
 */
export class PhoneAppServer {
  url = ''
  private server: Server | undefined

  /** The build's files under assets/, by name. */
  assets(): string[] {
    return readdirSync(join(sharedBuild('phone'), 'assets'))
  }

  async start(): Promise<void> {
    const dist = sharedBuild('phone')
    this.server = createServer(async (req, res) => {
      const path = posix.normalize(
        decodeURIComponent(req.url ?? '/').split('?')[0],
      )
      const file = fileInside(dist, extname(path) ? path : 'index.html')
      try {
        if (!file) throw new Error(`${path} is outside the build`)
        const body = await readFile(file)
        const type = TYPES[extname(file)] ?? 'application/octet-stream'
        res.writeHead(200, { 'Content-Type': type }).end(body)
      } catch {
        res.writeHead(404).end()
      }
    })
    await new Promise<void>((resolve) =>
      this.server?.listen(0, '127.0.0.1', resolve),
    )
    const { port } = this.server.address() as AddressInfo
    this.url = `http://127.0.0.1:${port}`
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => this.server?.close(() => resolve()))
  }
}
