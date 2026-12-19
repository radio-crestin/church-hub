import { closeSync, openSync, readSync, statSync } from 'node:fs'

/** Files already checked, by path: the stamp (hash, size, time) they had and whether it matched. */
const checked = new Map<string, { stamp: string; matches: boolean }>()

/**
 * Whether `path` exists and its SHA-256 is `sha256`. A file read once
 * (matching or not) is read again only when its size or time changes, so the
 * status can ask on every call without hashing a library each time.
 */
export function fileHasSha256(path: string, sha256: string): boolean {
  let stamp: string
  try {
    const stat = statSync(path)
    stamp = `${sha256}:${stat.size}:${stat.mtimeMs}`
  } catch {
    return false
  }
  const known = checked.get(path)
  if (known?.stamp === stamp) return known.matches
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
  checked.set(path, { stamp, matches })
  return matches
}
