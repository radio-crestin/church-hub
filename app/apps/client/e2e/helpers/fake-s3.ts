import { createHash } from 'node:crypto'
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http'
import type { AddressInfo } from 'node:net'

const etagOf = (body: Buffer) =>
  `"${createHash('sha1').update(body).digest('hex')}"`

/** What kind of bucket operation a request is. */
export type S3OpKind = 'GET' | 'HEAD' | 'PUT' | 'DELETE' | 'LIST' | 'MULTIPART'

/** One request the bucket answered (FakeS3 `ops`). */
export interface S3Op {
  at: number
  kind: S3OpKind
  path: string
  /** Its body's bytes and its answer's. */
  bytes: number
}

const opKind = (method: string, query: string): S3OpKind => {
  if (/(^|&)(uploads|uploadId)(=|&|$)/.test(query)) return 'MULTIPART'
  if (method === 'GET' && /(^|&)list-type=/.test(query)) return 'LIST'
  return (
    ['HEAD', 'PUT', 'DELETE'].includes(method) ? method : 'GET'
  ) as S3OpKind
}

/**
 * A tiny S3 stand-in for specs: path-style PUT, GET, HEAD and DELETE of
 * objects in memory, signatures not checked. GET is open, like a public
 * bucket, so the same server is both the S3 endpoint and the public URL.
 * Like the cloud sync bucket's policy, anonymous listing is refused (a
 * signed one is answered) and ETags are honoured: If-None-Match on GET
 * (304), If-Match and If-None-Match: * on PUT (412), as conditional writes.
 * Multipart uploads (create, upload part, list parts, list uploads, complete, abort) work
 * too, for the cloud backup bucket; presigned query strings are ignored.
 * Like the church bucket's CORS rule, a page may PUT a presigned upload
 * (preflight answered); a sent sha256 checksum is checked (400 BadDigest),
 * each object keeps its Content-Type, GET answers a Range, and a PUT with
 * x-amz-copy-source copies. `writes` keeps every stored PUT in order.
 */
export class FakeS3 {
  readonly objects = new Map<string, Buffer>()
  /**
   * The CORS rules of the buckets that have some (`PUT /<bucket>?cors`, the
   * XML), an empty text for one that lets no page in; any other bucket lets
   * every page read it.
   */
  readonly corsRules = new Map<string, string>()
  /**
   * Anyone may list the files under this prefix, asking with it, as MinIO's
   * "public folder" lets them; '' the whole bucket, null nothing.
   */
  listsPublicly: string | null = null
  /** Each object's Cache-Control, as its PUT sent it. */
  readonly cacheControl = new Map<string, string>()
  /** Each object's Content-Type and Content-Disposition, as its PUT sent them. */
  readonly contentType = new Map<string, string>()
  readonly contentDisposition = new Map<string, string>()
  /** Every request, as "METHOD /path", so a spec can see what was sent. */
  readonly requests: string[] = []
  /**
   * Every request with when it came and the bytes of its body or its
   * answer's, so a spec can count the bucket's operations and traffic.
   */
  readonly ops: S3Op[] = []
  /**
   * Every unsigned GET answered (a reader's: a browser or a PC, never the
   * service's own): its path, status and the bytes of its body.
   */
  readonly reads: { path: string; status: number; bytes: number }[] = []
  /** Paths answered with a redirect to the given location. */
  readonly redirects = new Map<string, string>()
  /** Paths never answered, like a stalled server. */
  readonly stalled = new Set<string>()
  /** Paths whose next request finds its connection closed, as a server closes one left idle. */
  readonly closedOnce = new Set<string>()
  /**
   * GETs of the paths it matches wait until release(): a download a spec
   * holds back while it looks at the app meanwhile.
   */
  holdBack: RegExp | null = null
  private held: (() => void)[] = []
  /** Paths answered only after this many ms, like a slow server. */
  readonly delays = new Map<string, number>()
  /**
   * Unsigned GETs of the paths it matches answered from a copy this many ms
   * old at most, like the CDN in front of production's bucket (s-maxage=5).
   */
  edgeCache: { match: RegExp; ms: number } | null = null
  private readonly edgeCopies = new Map<string, { body: Buffer; at: number }>()
  /** Reads of every path under a prefix answered only after this many ms. */
  readonly readDelays = new Map<string, number>()
  /** Every request answered this much later, like a remote store (production's: ~150 ms). */
  latencyMs = 0
  /** Paths answered with this HTTP status, like a server refusing them. */
  readonly statuses = new Map<string, number>()
  /** Refuse PUT and DELETE unsigned (anonymous writes): no Authorization header, no presigned query. */
  signedWritesOnly = false
  /** Like AWS S3 (R2 answers 412): an If-Match PUT on a key with no object answers 404 NoSuchKey. */
  missingIfMatchIs404 = false
  /** Every object a PUT stored, in order, with the body it stored then. */
  readonly writes: { path: string; body: Buffer }[] = []
  /** Multipart uploads in progress, by upload id: their key and parts. */
  readonly multipart = new Map<
    string,
    { path: string; parts: Map<number, Buffer> }
  >()
  private nextUploadId = 1
  private server: Server | undefined

  /** Answers a multipart request (`?uploads` or `?uploadId=`); false if not one. */
  private handleMultipart(
    method: string,
    path: string,
    query: URLSearchParams,
    body: Buffer,
    res: import('node:http').ServerResponse,
  ): boolean {
    if (method === 'GET' && query.has('uploads')) {
      const prefix = `${path}/${query.get('prefix') ?? ''}`
      const uploads = [...this.multipart]
        .filter(([, upload]) => upload.path.startsWith(prefix))
        .map(
          ([id, upload]) =>
            `<Upload><Key>${upload.path.slice(path.length + 1)}</Key><UploadId>${id}</UploadId><Initiated>${new Date().toISOString()}</Initiated></Upload>`,
        )
      res
        .writeHead(200, { 'Content-Type': 'application/xml' })
        .end(
          `<ListMultipartUploadsResult><IsTruncated>false</IsTruncated>${uploads.join('')}</ListMultipartUploadsResult>`,
        )
      return true
    }
    if (method === 'POST' && query.has('uploads')) {
      const uploadId = `e2e-upload-${this.nextUploadId++}`
      this.multipart.set(uploadId, { path, parts: new Map() })
      res
        .writeHead(200, { 'Content-Type': 'application/xml' })
        .end(
          `<InitiateMultipartUploadResult><UploadId>${uploadId}</UploadId></InitiateMultipartUploadResult>`,
        )
      return true
    }
    const uploadId = query.get('uploadId')
    if (!uploadId) return false
    const upload = this.multipart.get(uploadId)
    if (!upload || upload.path !== path) {
      res.writeHead(404).end('<Error><Code>NoSuchUpload</Code></Error>')
      return true
    }
    if (method === 'PUT') {
      upload.parts.set(Number(query.get('partNumber')), body)
      res.writeHead(200, { ETag: etagOf(body) }).end()
    } else if (method === 'GET') {
      const parts = [...upload.parts]
        .sort(([a], [b]) => a - b)
        .map(
          ([n, part]) =>
            `<Part><PartNumber>${n}</PartNumber><ETag>${etagOf(part).replace(/"/g, '&quot;')}</ETag><Size>${part.length}</Size></Part>`,
        )
      res
        .writeHead(200, { 'Content-Type': 'application/xml' })
        .end(`<ListPartsResult>${parts.join('')}</ListPartsResult>`)
    } else if (method === 'POST') {
      const numbers = [
        ...body.toString().matchAll(/<PartNumber>(\d+)<\/PartNumber>/g),
      ].map((match) => Number(match[1]))
      this.objects.set(
        path,
        Buffer.concat(
          numbers.map((n) => upload.parts.get(n) ?? Buffer.alloc(0)),
        ),
      )
      this.multipart.delete(uploadId)
      res.writeHead(200).end('<CompleteMultipartUploadResult/>')
    } else if (method === 'DELETE') {
      this.multipart.delete(uploadId)
      res.writeHead(204).end()
    }
    return true
  }

  async start(): Promise<void> {
    this.server = createServer((req, res) => {
      if (this.latencyMs)
        setTimeout(() => this.handle(req, res), this.latencyMs)
      else this.handle(req, res)
    })
    await new Promise<void>((resolve) =>
      this.server?.listen(0, '127.0.0.1', resolve),
    )
  }

  /** Reads or replaces a bucket's CORS rules, given back with ids, as S3 does. */
  private handleCorsRules(
    req: IncomingMessage,
    res: ServerResponse,
    bucket: string,
  ): void {
    if (req.method === 'GET') {
      const rules = this.corsRules.get(bucket)
      if (!rules) {
        res
          .writeHead(404)
          .end('<Error><Code>NoSuchCORSConfiguration</Code></Error>')
        return
      }
      let id = 0
      res
        .writeHead(200, { 'Content-Type': 'application/xml' })
        .end(rules.replace(/<CORSRule>/g, () => `<CORSRule><ID>r${id++}</ID>`))
      return
    }
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      this.corsRules.set(
        bucket,
        Buffer.concat(chunks)
          .toString()
          .replace(/<ID>.*?<\/ID>/g, ''),
      )
      res.writeHead(200).end()
    })
  }

  private handle(req: IncomingMessage, res: ServerResponse): void {
    const [rawPath, query = ''] = (req.url ?? '/').split('?')
    const path = decodeURIComponent(rawPath)
    this.requests.push(`${req.method} ${path}`)
    const op: S3Op = {
      at: Date.now(),
      kind: opKind(req.method ?? 'GET', query),
      path,
      bytes: 0,
    }
    this.ops.push(op)
    const end = res.end.bind(res)
    res.end = ((chunk?: unknown, ...rest: unknown[]) => {
      if (Buffer.isBuffer(chunk) || typeof chunk === 'string')
        op.bytes += Buffer.byteLength(chunk)
      return (end as (...args: unknown[]) => ServerResponse)(chunk, ...rest)
    }) as typeof res.end
    req.on('data', (chunk: Buffer) => {
      op.bytes += chunk.length
    })
    // A public bucket's CORS rule: the public app reads it from its origin,
    // and uploads to it with a presigned PUT.
    const bucket = path.split('/')[1]
    if (/(^|&)cors(=|&|$)/.test(query)) {
      this.handleCorsRules(req, res, bucket)
      return
    }
    const rules = this.corsRules.get(bucket)
    if (
      rules === undefined ||
      rules.includes(`<AllowedOrigin>${req.headers.origin}</AllowedOrigin>`)
    ) {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*')
    }
    if (req.method === 'OPTIONS') {
      res
        .writeHead(204, {
          'Access-Control-Allow-Methods': 'GET, HEAD, PUT',
          'Access-Control-Allow-Headers':
            req.headers['access-control-request-headers'] ?? '',
          'Access-Control-Max-Age': '600',
        })
        .end()
      return
    }
    const isBucketRoot = path.split('/').filter(Boolean).length === 1
    if (req.method === 'GET' && isBucketRoot && !req.headers.authorization) {
      const prefix = new URLSearchParams(query).get('prefix') ?? ''
      const isAllowed =
        this.listsPublicly !== null && prefix.startsWith(this.listsPublicly)
      const keys = [...this.objects.keys()]
        .filter((key) => key.startsWith(`/${bucket}/${prefix}`))
        .map((key) => `<Key>${key.slice(bucket.length + 2)}</Key>`)
      res
        .writeHead(isAllowed ? 200 : 403, {
          'Content-Type': 'application/xml',
        })
        .end(
          isAllowed
            ? `<ListBucketResult>${keys.join('')}</ListBucketResult>`
            : '<Error><Code>AccessDenied</Code></Error>',
        )
      return
    }
    if (req.method === 'GET' && /(^|&)list-type=/.test(query)) {
      if (!req.headers.authorization) {
        res.writeHead(403).end()
        return
      }
      const prefix = `${path}/${new URLSearchParams(query).get('prefix') ?? ''}`
      const keys = [...this.objects.keys()]
        .filter((key) => key.startsWith(prefix))
        .map(
          (key) =>
            `<Contents><Key>${key.slice(path.length + 1)}</Key><ETag>${etagOf(this.objects.get(key) as Buffer).replace(/"/g, '&quot;')}</ETag></Contents>`,
        )
      res
        .writeHead(200, { 'Content-Type': 'application/xml' })
        .end(
          `<ListBucketResult><IsTruncated>false</IsTruncated>${keys.join('')}</ListBucketResult>`,
        )
      return
    }
    const search = new URLSearchParams(query)
    if (search.has('uploads') || search.has('uploadId')) {
      const chunks: Buffer[] = []
      req.on('data', (chunk) => chunks.push(chunk))
      req.on('end', () => {
        this.handleMultipart(
          req.method ?? 'GET',
          path,
          search,
          Buffer.concat(chunks),
          res,
        )
      })
      return
    }
    const write = req.method === 'PUT' || req.method === 'DELETE'
    // Signed by the Authorization header, or presigned in the query.
    const signed = !!req.headers.authorization || search.has('X-Amz-Signature')
    if (write && this.signedWritesOnly && !signed) {
      res.writeHead(403).end()
      return
    }
    if (req.method === 'PUT') {
      const chunks: Buffer[] = []
      req.on('data', (chunk) => chunks.push(chunk))
      req.on('end', () => {
        const existing = this.objects.get(path)
        const ifMatch = req.headers['if-match']
        const ifNoneMatch = req.headers['if-none-match']
        if (ifMatch && !existing && this.missingIfMatchIs404) {
          res.writeHead(404).end('<Error><Code>NoSuchKey</Code></Error>')
          return
        }
        if (
          (ifMatch && (!existing || etagOf(existing) !== ifMatch)) ||
          (ifNoneMatch === '*' && existing)
        ) {
          res.writeHead(412).end()
          return
        }
        const copySource = req.headers['x-amz-copy-source']
        if (typeof copySource === 'string') {
          const from = decodeURIComponent(copySource)
          const source = this.objects.get(from)
          if (!source) {
            res.writeHead(404).end('<Error><Code>NoSuchKey</Code></Error>')
            return
          }
          this.objects.set(path, source)
          // S3 keeps the object's headers on its copy.
          for (const header of [
            this.contentType,
            this.cacheControl,
            this.contentDisposition,
          ]) {
            const value = header.get(from)
            if (value !== undefined) header.set(path, value)
          }
          res.writeHead(200).end('<CopyObjectResult/>')
          return
        }
        const body = Buffer.concat(chunks)
        const checksum = req.headers['x-amz-checksum-sha256']
        if (
          checksum &&
          checksum !== createHash('sha256').update(body).digest('base64')
        ) {
          res.writeHead(400).end('<Error><Code>BadDigest</Code></Error>')
          return
        }
        this.objects.set(path, body)
        this.writes.push({ path, body })
        const cacheControl = req.headers['cache-control']
        if (cacheControl) this.cacheControl.set(path, cacheControl)
        this.contentType.set(path, req.headers['content-type'] ?? '')
        const disposition = req.headers['content-disposition']
        if (disposition) this.contentDisposition.set(path, disposition)
        res.writeHead(200, { ETag: etagOf(body) }).end()
      })
      return
    }
    if (req.method === 'DELETE') {
      this.objects.delete(path)
      this.contentType.delete(path)
      res.writeHead(204).end()
      return
    }
    if (this.stalled.has(path)) return
    if (this.closedOnce.delete(path)) {
      req.socket.destroy()
      return
    }
    const status = this.statuses.get(path)
    if (status) {
      res.writeHead(status).end()
      return
    }
    const location = this.redirects.get(path)
    if (location) {
      res.writeHead(302, { Location: location }).end()
      return
    }
    const answer = () => {
      const body = this.readThroughEdge(path, signed, req.method)
      if (!body) {
        res.writeHead(404).end()
        return
      }
      const etag = etagOf(body)
      const type = this.contentType.get(path) || 'application/octet-stream'
      if (req.method === 'HEAD') {
        res
          .writeHead(200, {
            'Content-Length': body.length,
            'Content-Type': type,
            ETag: etag,
          })
          .end()
        return
      }
      const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
      if (range) {
        const start = Number(range[1])
        const end = range[2] ? Number(range[2]) : body.length - 1
        const part = body.subarray(start, end + 1)
        if (!signed) this.reads.push({ path, status: 206, bytes: part.length })
        res
          .writeHead(206, {
            'Content-Length': part.length,
            'Content-Range': `bytes ${start}-${start + part.length - 1}/${body.length}`,
            'Content-Type': type,
            ETag: etag,
          })
          .end(part)
        return
      }
      if (req.headers['if-none-match'] === etag) {
        if (!signed) this.reads.push({ path, status: 304, bytes: 0 })
        res.writeHead(304, { ETag: etag }).end()
        return
      }
      if (!signed) this.reads.push({ path, status: 200, bytes: body.length })
      res
        .writeHead(200, {
          'Content-Length': body.length,
          'Content-Type': type,
          ETag: etag,
        })
        .end(body)
    }
    const underPrefix = [...this.readDelays]
      .filter(([prefix]) => path.startsWith(prefix))
      .map(([, ms]) => ms)
    const answerLater = () =>
      setTimeout(answer, Math.max(this.delays.get(path) ?? 0, ...underPrefix))
    if (req.method === 'GET' && this.holdBack?.test(path)) {
      this.held.push(answerLater)
      return
    }
    answerLater()
  }

  /** The object, or for a reader the edge's copy of it (edgeCache). */
  private readThroughEdge(
    path: string,
    signed: boolean,
    method: string | undefined,
  ): Buffer | undefined {
    const current = this.objects.get(path)
    if (signed || method !== 'GET' || !this.edgeCache?.match.test(path)) {
      return current
    }
    const copy = this.edgeCopies.get(path)
    if (copy && Date.now() - copy.at < this.edgeCache.ms) return copy.body
    if (current) this.edgeCopies.set(path, { body: current, at: Date.now() })
    return current
  }

  /**
   * Resolves once no reader read anything for `ms` (the service's own
   * reads go on): what the readers went on to read is in `reads`.
   */
  async settled(ms: number): Promise<void> {
    let seen: number
    do {
      seen = this.reads.length
      await new Promise((resolve) => setTimeout(resolve, ms))
    } while (this.reads.length !== seen)
  }

  /** Answers the GETs held back (holdBack), and holds none from now on. */
  release(): void {
    this.holdBack = null
    for (const answer of this.held.splice(0)) answer()
  }

  get endpoint(): string {
    const { port } = this.server?.address() as AddressInfo
    return `http://127.0.0.1:${port}`
  }

  /** The object at a bucket-relative path, as text. */
  text(path: string): string | undefined {
    return this.objects.get(path)?.toString('utf8')
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections()
    await new Promise<void>((resolve) => this.server?.close(() => resolve()))
  }
}
