import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

import { fileInside } from './file-inside'
import { makeTempDir, removeTempDir } from './temp-dir'

const CLIENT_DIR = fileURLToPath(new URL('../..', import.meta.url))
const BUILD_TIMEOUT_MS = 300_000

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

/** This worker's phone build, made once (a folder of its own per worker). */
let distDir: string | undefined

function buildPhoneApp(): string {
  if (distDir) return distDir
  const outDir = makeTempDir('church-hub-phone-app-')
  const result = spawnSync(
    process.platform === 'win32' ? 'bun.exe' : 'bun',
    ['run', 'build:phone', '--outDir', outDir],
    {
      cwd: CLIENT_DIR,
      stdio: 'pipe',
      timeout: BUILD_TIMEOUT_MS,
      // The backend it ships with (currentBackendUrl.ts), whatever the shell sets.
      env: { ...process.env, VITE_SYNC_SERVICE_URL: '' },
    },
  )
  if (result.status !== 0) {
    throw new Error(
      `build:phone failed:\n${result.stdout?.toString()}\n${result.stderr?.toString()}`,
    )
  }
  distDir = outDir
  process.once('exit', () => removeTempDir(outDir))
  return outDir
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
    return readdirSync(join(buildPhoneApp(), 'assets'))
  }

  async start(): Promise<void> {
    const dist = buildPhoneApp()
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
