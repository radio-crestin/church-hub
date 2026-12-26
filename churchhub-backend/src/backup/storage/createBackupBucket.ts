import { AwsClient } from 'aws4fetch'
import type { BackupBucketSettings } from '../backupSettings'
import { completeMultipartOnce } from './completeMultipartOnce'
import { CONDITION_FAILED, putConditionally } from '../../utils/putConditionally'
import { putIfMatch } from '../../utils/putIfMatch'
import { StoreRequestError } from '../../utils/StoreRequestError'
import {
  LONG_CALL_MS,
  putDeadlineMs,
  SHORT_CALL_MS,
  storeSignal,
} from '../../utils/storeDeadline'
import { trimTrailingSlashes } from '../../utils/trimTrailingSlashes'

/** How long a presigned upload-part or download URL works. */
export const PRESIGN_TTL_SECONDS = 15 * 60
/** How long a presigned whole-file PUT (manifest, blob) works. */
export const FILE_PUT_TTL_SECONDS = 5 * 60

export interface StoredObject {
  key: string
  size: number
  /** Unix ms. */
  lastModified: number
}

export interface InFlightUpload {
  key: string
  uploadId: string
  /** Unix ms. */
  initiatedAt: number
}

export interface UploadedPart {
  partNumber: number
  etag: string
  size: number
}

/**
 * A bucket only this service holds the keys of: the private backup bucket,
 * and the releases' files (src/releases).
 */
export interface BackupBucket {
  /** The object and its ETag, or null when it doesn't exist. */
  get(key: string): Promise<{ text: string; etag: string } | null>
  /** The new ETag, or null when the condition failed (compare-and-swap). */
  put(
    key: string,
    body: string,
    condition: { ifMatch: string } | { ifNoneMatch: '*' }
  ): Promise<string | null>
  /** The object's size, or null when it doesn't exist. */
  size(key: string): Promise<number | null>
  /** Objects under `prefix`, in key order; at most `limit` when given. */
  list(prefix: string, limit?: number): Promise<StoredObject[]>
  delete(key: string): Promise<void>
  createMultipartUpload(key: string): Promise<string>
  /** A PUT URL for one part, signed for exactly `contentLength` bytes. */
  presignUploadPart(
    key: string,
    uploadId: string,
    partNumber: number,
    contentLength: number
  ): Promise<string>
  /** Sends one part from this service itself; its ETag. */
  uploadPart(
    key: string,
    uploadId: string,
    partNumber: number,
    bytes: Uint8Array
  ): Promise<string>
  /** Multipart uploads not completed nor aborted yet, under `prefix`. */
  listMultipartUploads(prefix: string): Promise<InFlightUpload[]>
  listParts(key: string, uploadId: string): Promise<UploadedPart[]>
  completeMultipartUpload(
    key: string,
    uploadId: string,
    parts: UploadedPart[]
  ): Promise<void>
  abortMultipartUpload(key: string, uploadId: string): Promise<void>
  /**
   * A PUT URL for a whole new object (5 minutes), signed for exactly
   * `contentLength` bytes and `If-None-Match: *`: it can't overwrite one.
   */
  presignCreate(key: string, contentLength: number): Promise<string>
  presignGet(key: string): Promise<string>
}

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const tag = (xml: string, name: string) =>
  xml.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1]

/**
 * The status an error in a 200 completion answer stands for: S3 sends
 * InternalError and the like that way when completing fails late (the
 * outcome is unknown); NoSuchUpload means the upload is gone.
 */
function lateErrorStatus(code: string): number {
  if (code === 'NoSuchUpload') return 404
  return /^(InternalError|SlowDown|ServiceUnavailable)$/.test(code) ? 503 : 400
}

/**
 * The private bucket the encrypted backups live in, on any S3-compatible
 * store with multipart uploads and conditional writes (R2, AWS S3, MinIO),
 * path-style and signed with SigV4. Errors carry only the operation, the
 * status and S3's error code: never an object key.
 */
export function createBackupBucket(settings: BackupBucketSettings): BackupBucket {
  const credentials = {
    accessKeyId: settings.accessKeyId,
    secretAccessKey: settings.secretAccessKey,
    service: 's3',
    region: settings.region,
  }
  // A few quick retries on 5xx, not aws4fetch's default ten with backoff.
  const client = new AwsClient({ ...credentials, retries: 3 })
  // Conditional writes: one request per try, never resent by the client.
  const onceClient = new AwsClient({ ...credentials, retries: 0 })
  const urlOf = (endpoint: string, key = '') => {
    const base = `${trimTrailingSlashes(endpoint)}/${settings.bucket}`
    return key ? `${base}/${key.split('/').map(encodeURIComponent).join('/')}` : base
  }
  const objectUrl = (key: string, query: Record<string, string> = {}) => {
    const url = new URL(urlOf(settings.endpoint, key))
    for (const [name, value] of Object.entries(query)) {
      url.searchParams.set(name, value)
    }
    return url.toString()
  }

  /** One call, within its deadline; `once`: sent once, whatever the answer. */
  const send = async (
    operation: string,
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
      signal: storeSignal(timeoutMs),
    })
    if (response.ok || response.status === 404 || allowed(response.status)) {
      return response
    }
    const body = await response.text().catch(() => '')
    const code = body.match(/<Code>([A-Za-z0-9.]{1,64})<\/Code>/)?.[1] ?? 'unknown'
    throw new StoreRequestError(operation, response.status, code)
  }

  const presign = async (
    method: 'GET' | 'PUT',
    key: string,
    query: Record<string, string> = {},
    headers: Record<string, string> = {},
    ttlSeconds = PRESIGN_TTL_SECONDS
  ) => {
    const url = new URL(urlOf(settings.presignEndpoint, key))
    for (const [name, value] of Object.entries(query)) {
      url.searchParams.set(name, value)
    }
    url.searchParams.set('X-Amz-Expires', String(ttlSeconds))
    // allHeaders: aws4fetch leaves Content-Length out of the signature
    // otherwise; signed, the store refuses a body of any other length.
    const signed = await client.sign(url.toString(), {
      method,
      headers,
      aws: { signQuery: true, allHeaders: true },
    })
    return signed.url
  }

  const headEtag = async (key: string): Promise<string | null> => {
    const response = await send('HeadObject', objectUrl(key), { method: 'HEAD' })
    return response.status === 404 ? null : (response.headers.get('ETag') ?? '')
  }

  const sizeOf = async (key: string): Promise<number | null> => {
    const response = await send('HeadObject', objectUrl(key), { method: 'HEAD' })
    if (response.status === 404) return null
    return Number(response.headers.get('Content-Length') ?? 0)
  }

  const getObject = async (key: string) => {
    const response = await send(
      'GetObject',
      objectUrl(key),
      { method: 'GET' },
      { timeoutMs: LONG_CALL_MS }
    )
    if (response.status === 404) return null
    return {
      text: await response.text(),
      etag: response.headers.get('ETag') ?? '',
    }
  }

  return {
    get: getObject,
    async put(key, body, condition) {
      const bytes = new TextEncoder().encode(body)
      const write = (header: Record<string, string>) =>
        send(
          'PutObject',
          objectUrl(key),
          {
            method: 'PUT',
            body: bytes,
            headers: { 'Content-Type': 'application/json', ...header },
          },
          {
            allowed: (status) => CONDITION_FAILED.has(status),
            timeoutMs: putDeadlineMs(bytes.byteLength),
            once: true,
          }
        )
      const ifMatch = 'ifMatch' in condition ? condition.ifMatch : null
      const response = await putConditionally({
        body: bytes,
        expected: ifMatch,
        attempt: () =>
          ifMatch
            ? putIfMatch(
                urlOf(settings.endpoint),
                ifMatch,
                (etag) => write({ 'If-Match': etag }),
                () => headEtag(key)
              )
            : write({ 'If-None-Match': '*' }),
        current: async () => {
          const found = await getObject(key)
          return found && { bytes: new TextEncoder().encode(found.text), etag: found.etag }
        },
      })
      if (CONDITION_FAILED.has(response.status)) {
        await response.body?.cancel()
        return null
      }
      return response.headers.get('ETag') ?? ''
    },
    size: sizeOf,
    async list(prefix, limit) {
      const objects: StoredObject[] = []
      let token: string | undefined
      do {
        const query = new URLSearchParams({ 'list-type': '2', prefix })
        if (limit) query.set('max-keys', String(limit))
        if (token) query.set('continuation-token', token)
        const response = await send(
          'ListObjectsV2',
          `${urlOf(settings.endpoint)}?${query}`,
          { method: 'GET' }
        )
        const xml = await response.text()
        for (const [, entry] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
          objects.push({
            key: decodeXml(tag(entry, 'Key') ?? ''),
            size: Number(tag(entry, 'Size') ?? 0),
            lastModified: Date.parse(tag(entry, 'LastModified') ?? '') || 0,
          })
        }
        token = /<IsTruncated>true<\/IsTruncated>/.test(xml)
          ? decodeXml(tag(xml, 'NextContinuationToken') ?? '') || undefined
          : undefined
      } while (token && (!limit || objects.length < limit))
      return limit ? objects.slice(0, limit) : objects
    },
    async delete(key) {
      await send('DeleteObject', objectUrl(key), { method: 'DELETE' })
    },
    // Resent by the client after a lost answer, a creation only leaves an
    // empty upload behind, which maintenance aborts (abortStaleUploads).
    async createMultipartUpload(key) {
      const response = await send(
        'CreateMultipartUpload',
        objectUrl(key, { uploads: '' }),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
        }
      )
      const uploadId = tag(await response.text(), 'UploadId')
      if (!uploadId) throw new Error('S3 CreateMultipartUpload failed: no UploadId')
      return decodeXml(uploadId)
    },
    presignUploadPart(key, uploadId, partNumber, contentLength) {
      return presign(
        'PUT',
        key,
        { partNumber: String(partNumber), uploadId },
        { 'content-length': String(contentLength) }
      )
    },
    async uploadPart(key, uploadId, partNumber, bytes) {
      const response = await send(
        'UploadPart',
        objectUrl(key, { partNumber: String(partNumber), uploadId }),
        { method: 'PUT', body: bytes },
        { timeoutMs: putDeadlineMs(bytes.byteLength) }
      )
      if (response.status === 404) {
        throw new StoreRequestError('UploadPart', 404, 'NoSuchUpload')
      }
      return response.headers.get('ETag') ?? ''
    },
    async listMultipartUploads(prefix) {
      const uploads: InFlightUpload[] = []
      let keyMarker: string | undefined
      let uploadIdMarker: string | undefined
      do {
        const query = new URLSearchParams({ uploads: '', prefix })
        if (keyMarker) query.set('key-marker', keyMarker)
        if (uploadIdMarker) query.set('upload-id-marker', uploadIdMarker)
        const response = await send(
          'ListMultipartUploads',
          `${urlOf(settings.endpoint)}?${query}`,
          { method: 'GET' }
        )
        const xml = await response.text()
        for (const [, entry] of xml.matchAll(/<Upload>([\s\S]*?)<\/Upload>/g)) {
          uploads.push({
            key: decodeXml(tag(entry, 'Key') ?? ''),
            uploadId: decodeXml(tag(entry, 'UploadId') ?? ''),
            initiatedAt: Date.parse(tag(entry, 'Initiated') ?? '') || 0,
          })
        }
        const truncated = /<IsTruncated>true<\/IsTruncated>/.test(xml)
        keyMarker = truncated ? decodeXml(tag(xml, 'NextKeyMarker') ?? '') : undefined
        uploadIdMarker = truncated
          ? decodeXml(tag(xml, 'NextUploadIdMarker') ?? '')
          : undefined
      } while (keyMarker)
      return uploads
    },
    async listParts(key, uploadId) {
      const response = await send('ListParts', objectUrl(key, { uploadId }), {
        method: 'GET',
      })
      if (response.status === 404) return []
      const xml = await response.text()
      return [...xml.matchAll(/<Part>([\s\S]*?)<\/Part>/g)].map(([, part]) => ({
        partNumber: Number(tag(part, 'PartNumber')),
        etag: decodeXml(tag(part, 'ETag') ?? ''),
        size: Number(tag(part, 'Size')),
      }))
    },
    async completeMultipartUpload(key, uploadId, parts) {
      const body = `<CompleteMultipartUpload>${parts
        .map(
          (part) =>
            `<Part><PartNumber>${part.partNumber}</PartNumber><ETag>${escapeXml(part.etag)}</ETag></Part>`
        )
        .join('')}</CompleteMultipartUpload>`
      await completeMultipartOnce({
        expectedSize: parts.reduce((sum, part) => sum + part.size, 0),
        size: () => sizeOf(key),
        attempt: async () => {
          const response = await send(
            'CompleteMultipartUpload',
            objectUrl(key, { uploadId }),
            { method: 'POST', body, headers: { 'Content-Type': 'application/xml' } },
            { timeoutMs: LONG_CALL_MS, once: true }
          )
          // S3 can answer 200 with an <Error> body when completing fails late.
          const xml = await response.text()
          if (response.status === 404 || /<Error>/.test(xml)) {
            const code = tag(xml, 'Code') ?? 'NoSuchUpload'
            const status = response.status === 404 ? 404 : lateErrorStatus(code)
            throw new StoreRequestError('CompleteMultipartUpload', status, code)
          }
        },
      })
    },
    // A resent abort finds the upload gone (404), which send accepts.
    async abortMultipartUpload(key, uploadId) {
      await send('AbortMultipartUpload', objectUrl(key, { uploadId }), {
        method: 'DELETE',
      })
    },
    presignCreate(key, contentLength) {
      return presign(
        'PUT',
        key,
        {},
        { 'content-length': String(contentLength), 'if-none-match': '*' },
        FILE_PUT_TTL_SECONDS
      )
    },
    presignGet(key) {
      return presign('GET', key)
    },
  }
}
