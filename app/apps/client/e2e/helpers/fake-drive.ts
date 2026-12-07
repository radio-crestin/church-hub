import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/**
 * The Google Drive API for specs (the server's DRIVE_API_ORIGIN): an empty
 * app-data folder with room to spare, and every upload kept as it arrived,
 * so a spec reads exactly what left the computer.
 */
export class FakeDrive {
  readonly uploads: Buffer[] = []
  private server: Server | undefined

  get url(): string {
    const { port } = this.server?.address() as AddressInfo
    return `http://127.0.0.1:${port}`
  }

  async start(): Promise<void> {
    this.server = createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer) => chunks.push(chunk))
      req.on('end', () => {
        const path = new URL(req.url ?? '/', 'http://127.0.0.1').pathname
        res.writeHead(200, { 'Content-Type': 'application/json' })
        if (path === '/upload/drive/v3/files') {
          this.uploads.push(Buffer.concat(chunks))
          const id = `drive-file-${this.uploads.length}`
          res.end(JSON.stringify({ id, name: `${id}.db` }))
        } else if (path === '/drive/v3/about') {
          res.end(
            JSON.stringify({
              storageQuota: { limit: String(1e12), usage: '0' },
            }),
          )
        } else {
          res.end(JSON.stringify({ files: [] }))
        }
      })
    })
    await new Promise<void>((resolve) =>
      this.server?.listen(0, '127.0.0.1', resolve),
    )
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => this.server?.close(() => resolve()))
  }
}
