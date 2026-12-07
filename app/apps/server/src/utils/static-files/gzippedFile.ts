import type { Stats } from 'node:fs'

/** Text the browser downloads in full: worth gzipping once and keeping. */
const COMPRESSIBLE = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.svg',
  '.txt',
  '.xml',
  '.webmanifest',
])
const MIN_BYTES = 1024

/** Each file's gzipped bytes, per version of it (path, size, mtime). */
const cache = new Map<string, Uint8Array<ArrayBuffer>>()

/**
 * The file gzipped, made once per version and kept in memory (a build's
 * client is a few MB, about a third of that gzipped); null when it isn't
 * worth it (small, or already compressed: images, fonts, media).
 */
export async function gzippedFile(
  filePath: string,
  ext: string,
  stats: Stats,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!COMPRESSIBLE.has(ext) || stats.size < MIN_BYTES) return null
  const key = `${filePath}:${stats.size}:${stats.mtimeMs}`
  const cached = cache.get(key)
  if (cached) return cached
  const bytes = Bun.gzipSync(
    new Uint8Array(await Bun.file(filePath).arrayBuffer()),
  )
  cache.set(key, bytes)
  return bytes
}
