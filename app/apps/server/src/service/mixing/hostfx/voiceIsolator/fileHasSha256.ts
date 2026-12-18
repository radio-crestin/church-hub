import { closeSync, openSync, readSync, statSync } from 'node:fs'

/** Files already checked, by path: their size and time when they matched. */
const checked = new Map<string, string>()

/**
 * Whether `path` exists and its SHA-256 is `sha256`. A file read once is
 * read again only when its size or time changes, so the status can ask on
 * every call without hashing a library each time.
 */
export function fileHasSha256(path: string, sha256: string): boolean {
  let stamp: string
  try {
    const stat = statSync(path)
    stamp = `${sha256}:${stat.size}:${stat.mtimeMs}`
  } catch {
    return false
  }
  if (checked.get(path) === stamp) return true
  const hasher = new Bun.CryptoHasher('sha256')
  const chunk = Buffer.alloc(1 << 20)
  const fd = openSync(path, 'r')
  try {
    for (let read = readSync(fd, chunk); read > 0; read = readSync(fd, chunk)) {
      hasher.update(chunk.subarray(0, read))
    }
  } finally {
    closeSync(fd)
  }
  const matches = hasher.digest('hex') === sha256
  if (matches) checked.set(path, stamp)
  else checked.delete(path)
  return matches
}
