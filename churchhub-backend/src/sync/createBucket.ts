import { AwsClient } from 'aws4fetch'
import { SyncError } from './SyncError'
import { CONDITION_FAILED, putConditionally } from '../utils/putConditionally'
import { putIfMatch } from '../utils/putIfMatch'
import { StoreRequestError } from '../utils/StoreRequestError'
import {
  LONG_CALL_MS,
  putDeadlineMs,
  SHORT_CALL_MS,
  storeSignal,
} from '../utils/storeDeadline'
import { trimTrailingSlashes } from '../utils/trimTrailingSlashes'
import type { Bindings } from '../types'

export interface PutOptions {
  contentType: string
  cacheControl: string
  /** Write only if the object still has this ETag (compare-and-swap). */
  ifMatch?: string
  /** Write only if no object has this key yet. */
  ifNoneMatch?: '*'
  /** Told the status and S3's error code of a refused write (diagnostics). */
  onRefused?: (status: number, code: string) => void
}

/** A bucket only this service writes to (with its keys). */
export interface Bucket {
  /** The new object's ETag, or null when a condition failed (412). */
  put(
    key: string,
    body: Uint8Array,
    options: PutOptions
  ): Promise<string | null>
  /** The object and its ETag, or null when it doesn't exist. */
  get(key: string): Promise<{ bytes: ArrayBuffer; etag: string } | null>
  /** The object's ETag, without its body, or null when it doesn't exist. */
  etag(key: string): Promise<string | null>
  /** The object's length and type, without its body, or null when it doesn't exist. */
  head(key: string): Promise<ObjectInfo | null>
  /** The object's first `length` bytes (fewer when it is shorter), or null when it doesn't exist. */
  readStart(key: string, length: number): Promise<Uint8Array | null>
  /** Copies an object inside the bucket, its headers included (no bytes pass through here). */
  copy(fromKey: string, toKey: string): Promise<void>
  /** Every key under `prefix` (listing needs the service's keys). */
  list(prefix: string): Promise<string[]>
  /** Every object under `prefix` with its ETag ('' when the listing gives none) and size. */
  listWithEtags(prefix: string): Promise<ListedObject[]>
  delete(key: string): Promise<void>
  /** Where readers GET `key` from, without credentials. */
  publicUrl(key: string): string
  /**
   * A URL that lets its holder PUT exactly this object (its type, length
   * and cache rule are signed) for `ttlSeconds`, without the service's keys.
   */
  presignPut(key: string, object: PresignedObject, ttlSeconds: number): Promise<string>
}

export interface ObjectInfo {
  size: number
  type: string
}

export interface ListedObject {
  key: string
  etag: string
  /** Bytes, as the listing gives them (0 when it gives none). */
  size: number
}

/** What a presigned PUT must send: the signed headers. */
export interface PresignedObject {
  contentType: string
  contentLength: number
  cacheControl: string
  /** Signed too, when given (e.g. `attachment`). */
  contentDisposition?: string
  /**
   * The content's sha256 (hex), signed as `x-amz-checksum-sha256`, so a
   * store that checks it refuses any other bytes.
   */
  sha256?: string
}

/** A hex sha256 as S3's checksum headers carry it (base64). */
export function checksumHeader(sha256: string): string {
  const bytes = sha256.match(/../g)?.map((pair) => parseInt(pair, 16)) ?? []
  return btoa(String.fromCharCode(...bytes))
}

/** The headers a presigned PUT of `object` must send (each one is signed). */
export function presignedHeaders(object: PresignedObject): Record<string, string> {
  return {
    'Content-Type': object.contentType,
    'Cache-Control': object.cacheControl,
    ...(object.contentDisposition && { 'Content-Disposition': object.contentDisposition }),
    ...(object.sha256 && { 'x-amz-checksum-sha256': checksumHeader(object.sha256) }),
  }
}

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

/** S3's error `<Code>` (e.g. AccessDenied), or `unknown`. */
async function errorCode(response: Response): Promise<string> {
  const body = await response.text().catch(() => '')
  return body.match(/<Code>([A-Za-z0-9.]{1,64})<\/Code>/)?.[1] ?? 'unknown'
}

/** How a bucket's calls run, for a caller that needs a deadline or no retries. */
export interface BucketOptions {
  /** Ends every call still running when it aborts (each call also has its own deadline). */
  signal?: AbortSignal
  /**
   * Retries of an idempotent call answered 5xx or 429 (aws4fetch's default:
   * 10). Conditional writes are never retried by the client (putConditionally).
   */
  retries?: number
}

/**
 * Any S3-compatible bucket with conditional writes (R2, AWS S3, MinIO…),
 * path-style and signed with SigV4, from the S3_* settings: the public
 * bucket readers fetch from, or (`name`) the one holding the churches'
 * encrypted state.
 */
export function createBucket(
  env: Bindings,
  name = env.S3_BUCKET,
  { signal, retries }: BucketOptions = {}
): Bucket {
  const { S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_PUBLIC_URL } =
    env
  if (
    !S3_ENDPOINT ||
    !name ||
    !S3_ACCESS_KEY_ID ||
    !S3_SECRET_ACCESS_KEY ||
    !S3_PUBLIC_URL
  ) {
    throw new SyncError(
      503,
      'not_configured',
      'Cloud sync storage is not configured'
    )
  }
  const credentials = {
    accessKeyId: S3_ACCESS_KEY_ID,
    secretAccessKey: S3_SECRET_ACCESS_KEY,
    service: 's3',
    region: env.S3_REGION || 'auto',
  }
  const client = new AwsClient({ ...credentials, retries })
  // Conditional writes: one request per try, never resent by the client.
  const onceClient = new AwsClient({ ...credentials, retries: 0 })
  const bucketUrl = (endpoint: string) => `${trimTrailingSlashes(endpoint)}/${name}`
  const base = bucketUrl(S3_ENDPOINT)
  const encodeKey = (key: string) => key.split('/').map(encodeURIComponent).join('/')
  const objectUrl = (key: string) => `${base}/${encodeKey(key)}`
  // The address uploaders reach, when the service's own is internal.
  const presignBase = bucketUrl(env.S3_PRESIGN_ENDPOINT || S3_ENDPOINT)

  /** One call, within its deadline; `once`: sent once, whatever the answer. */
  const send = async (
    url: string,
    init: RequestInit,
    {
      allowed = () => false,
      timeoutMs = SHORT_CALL_MS,
      once = false,
    }: { allowed?: (status: number) => boolean; timeoutMs?: number; once?: boolean } = {}
  ): Promise<Response> => {
    const response = await (once ? onceClient : client).fetch(url, {
      ...init,
      signal: storeSignal(timeoutMs, signal),
    })
    if (response.ok || response.status === 404 || allowed(response.status)) {
      return response
    }
    // The URL, its query and S3's error body name the object key (a church's
    // path secret): the message keeps only the method, status and S3's code.
    const code = await errorCode(response)
    throw new StoreRequestError(init.method ?? 'GET', response.status, code)
  }

  const headEtag = async (key: string): Promise<string | null> => {
    const response = await send(objectUrl(key), { method: 'HEAD' })
    return response.status === 404 ? null : (response.headers.get('ETag') ?? '')
  }

  const getObject = async (key: string) => {
    const response = await send(objectUrl(key), { method: 'GET' }, { timeoutMs: LONG_CALL_MS })
    if (response.status === 404) return null
    return {
      bytes: await response.arrayBuffer(),
      etag: response.headers.get('ETag') ?? '',
    }
  }

  const listObjects = async (prefix: string): Promise<ListedObject[]> => {
    const objects: ListedObject[] = []
    let token: string | undefined
    do {
      const query = new URLSearchParams({ 'list-type': '2', prefix })
      if (token) query.set('continuation-token', token)
      const response = await send(`${base}?${query}`, { method: 'GET' })
      const xml = await response.text()
      for (const [contents] of xml.matchAll(/<Contents>[\s\S]*?<\/Contents>/g)) {
        objects.push({
          key: decodeXml(contents.match(/<Key>([^<]*)<\/Key>/)?.[1] ?? ''),
          etag: decodeXml(contents.match(/<ETag>([^<]*)<\/ETag>/)?.[1] ?? ''),
          size: Number(contents.match(/<Size>(\d+)<\/Size>/)?.[1] ?? 0),
        })
      }
      token = /<IsTruncated>true<\/IsTruncated>/.test(xml)
        ? decodeXml(
            xml.match(/<NextContinuationToken>([^<]*)</)?.[1] ?? ''
          ) || undefined
        : undefined
    } while (token)
    return objects
  }

  return {
    async put(key, body, options) {
      const write = (condition: Record<string, string>, once = false) =>
        send(
          objectUrl(key),
          {
            method: 'PUT',
            body,
            headers: {
              'Content-Type': options.contentType,
              'Cache-Control': options.cacheControl,
              ...condition,
            },
          },
          {
            allowed: (status) => CONDITION_FAILED.has(status),
            timeoutMs: putDeadlineMs(body.byteLength),
            once,
          }
        )
      const { ifMatch, ifNoneMatch } = options
      const response =
        ifMatch || ifNoneMatch
          ? await putConditionally({
              body,
              expected: ifMatch ?? null,
              attempt: () =>
                ifMatch
                  ? putIfMatch(
                      base,
                      ifMatch,
                      (etag) => write({ 'If-Match': etag }, true),
                      () => headEtag(key)
                    )
                  : write({ 'If-None-Match': ifNoneMatch as string }, true),
              current: async () => {
                const found = await getObject(key)
                return found && { bytes: new Uint8Array(found.bytes), etag: found.etag }
              },
              signal,
            })
          : await write({})
      if (CONDITION_FAILED.has(response.status)) {
        options.onRefused?.(response.status, await errorCode(response))
        return null
      }
      return response.headers.get('ETag') ?? ''
    },
    get: getObject,
    etag: headEtag,
    async head(key) {
      const response = await send(objectUrl(key), { method: 'HEAD' })
      if (response.status === 404) return null
      return {
        size: Number(response.headers.get('Content-Length') ?? 0),
        type: response.headers.get('Content-Type') ?? '',
      }
    },
    async readStart(key, length) {
      const response = await send(objectUrl(key), {
        method: 'GET',
        headers: { Range: `bytes=0-${length - 1}` },
      })
      if (response.status === 404) return null
      return new Uint8Array(await response.arrayBuffer()).slice(0, length)
    },
    async copy(fromKey, toKey) {
      await send(
        objectUrl(toKey),
        {
          method: 'PUT',
          headers: { 'x-amz-copy-source': `/${name}/${encodeKey(fromKey)}` },
        },
        { timeoutMs: LONG_CALL_MS }
      )
    },
    async list(prefix) {
      return (await listObjects(prefix)).map((object) => object.key)
    },
    listWithEtags: (prefix) => listObjects(prefix),
    async delete(key) {
      await send(objectUrl(key), { method: 'DELETE' })
    },
    publicUrl(key) {
      return `${trimTrailingSlashes(S3_PUBLIC_URL)}/${key}`
    },
    async presignPut(key, object, ttlSeconds) {
      const url = new URL(`${presignBase}/${encodeKey(key)}`)
      url.searchParams.set('X-Amz-Expires', String(ttlSeconds))
      // allHeaders: aws4fetch leaves Content-Length out of the signature
      // otherwise; signed, the store refuses a body of any other length.
      const signed = await client.sign(url.toString(), {
        method: 'PUT',
        headers: {
          ...presignedHeaders(object),
          'Content-Length': String(object.contentLength),
        },
        aws: { signQuery: true, allHeaders: true },
      })
      return signed.url
    },
  }
}
