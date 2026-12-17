import type { Bucket } from '../../src/sync/createBucket'
import type { SyncStore } from '../../src/sync/state/ChurchState'
import { memoryKv } from '../support/memoryKv'

/** A bucket in memory, with S3's conditional writes. */
export function memoryBucket(): Bucket & { keys(): string[] } {
  const objects = new Map<string, { bytes: ArrayBuffer; etag: string; type: string }>()
  let version = 0
  return {
    async put(key, body, options) {
      const current = objects.get(key)
      if (options.ifNoneMatch === '*' && current) return null
      if (options.ifMatch !== undefined && current?.etag !== options.ifMatch) {
        return null
      }
      const etag = `"${++version}"`
      objects.set(key, {
        bytes: body.slice().buffer as ArrayBuffer,
        etag,
        type: options.contentType,
      })
      return etag
    },
    async get(key) {
      const object = objects.get(key)
      return object ? { bytes: object.bytes, etag: object.etag } : null
    },
    async etag(key) {
      return objects.get(key)?.etag ?? null
    },
    async head(key) {
      const object = objects.get(key)
      return object ? { size: object.bytes.byteLength, type: object.type } : null
    },
    async readStart(key, length) {
      const object = objects.get(key)
      return object ? new Uint8Array(object.bytes.slice(0, length)) : null
    },
    async copy(fromKey, toKey) {
      const object = objects.get(fromKey)
      if (object) objects.set(toKey, { ...object, etag: `"${++version}"` })
    },
    async list(prefix) {
      return [...objects.keys()].filter((key) => key.startsWith(prefix))
    },
    async listWithEtags(prefix) {
      return [...objects]
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, object]) => ({ key, etag: object.etag, size: object.bytes.byteLength }))
    },
    async delete(key) {
      objects.delete(key)
    },
    publicUrl: (key) => `https://bucket.test/${key}`,
    presignPut: async (key) => `https://bucket.test/${key}?X-Amz-Signature=test`,
    keys: () => [...objects.keys()],
  }
}

/** A sync store whose states share the public bucket, as by default. */
export function memoryStore(): SyncStore & { bucket: ReturnType<typeof memoryBucket> } {
  const bucket = memoryBucket()
  return { bucket, states: bucket, secret: 'test-sync-secret', seen: memoryKv() as unknown as KVNamespace }
}
