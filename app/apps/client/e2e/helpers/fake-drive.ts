import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

interface DriveFile {
  id: string
  name: string
  contents: Buffer
}

/** The database inside a multipart upload (its metadata part, then the file). */
function uploadedFile(body: Buffer): Omit<DriveFile, 'id'> {
  const boundary = body.subarray(0, body.indexOf('\r\n'))
  const name = /"name":"([^"]+)"/.exec(body.toString('latin1', 0, 4096))?.[1]
  return {
    name: name ?? '',
    contents: body.subarray(
      body.indexOf('SQLite format 3'),
      body.lastIndexOf(boundary) - 2,
    ),
  }
}

/**
 * The Google Drive API for specs (the server's DRIVE_API_ORIGIN): an
 * app-data folder with room to spare. Every upload is kept as it arrived,
 * so a spec reads exactly what left the computer, and can be listed and
 * downloaded again. `hold()` makes it slow for as long as a spec needs.
 */
export class FakeDrive {
  readonly uploads: Buffer[] = []
  private readonly files: DriveFile[] = []
  private server: Server | undefined
  private held: Promise<void> | undefined

  get url(): string {
    const { port } = this.server?.address() as AddressInfo
    return `http://127.0.0.1:${port}`
  }

  /**
   * Until the function it returns is called, an upload is taken in but not
   * answered, and a download stops half way.
   */
  hold(): () => void {
    let release = () => {}
    this.held = new Promise((resolve) => {
      release = () => {
        this.held = undefined
        resolve()
      }
    })
    return release
  }

  async start(): Promise<void> {
    this.server = createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer) => chunks.push(chunk))
      req.on('end', async () => {
        const path = new URL(req.url ?? '/', 'http://127.0.0.1').pathname
        const json = (body: unknown) => {
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(body))
        }
        if (path === '/upload/drive/v3/files') {
          const body = Buffer.concat(chunks)
          this.uploads.push(body)
          await this.held
          const id = `drive-file-${this.uploads.length}`
          const file = { id, ...uploadedFile(body) }
          this.files.push(file)
          return json({ id, name: file.name })
        }
        if (path === '/drive/v3/about') {
          return json({ storageQuota: { limit: String(1e12), usage: '0' } })
        }
        const wanted = this.files.find(
          ({ id }) => path === `/drive/v3/files/${id}`,
        )
        if (wanted) {
          const { contents } = wanted
          res.writeHead(200, { 'Content-Length': contents.length })
          const half = Math.floor(contents.length / 2)
          res.write(contents.subarray(0, half))
          await this.held
          return res.end(contents.subarray(half))
        }
        json({
          files: this.files.map(({ id, name, contents }) => ({
            id,
            name,
            size: String(contents.length),
          })),
        })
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
