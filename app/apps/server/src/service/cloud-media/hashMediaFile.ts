import { hashFile } from './hashFile'

/** Hashes already computed, by file id, size and modification time. */
const known = new Map<string, string>()

/**
 * sha256 of a media file (hex), its name in the church's bucket. A gallery
 * file never changes under its id, so each is read once per run.
 */
export async function hashMediaFile(
  path: string,
  key: string,
): Promise<string> {
  const cached = known.get(key)
  if (cached) return cached
  const hash = await hashFile(path)
  known.set(key, hash)
  return hash
}
