import type { Bucket } from '../createBucket'

/**
 * Copies the church's media (its files and media/index.json) from one
 * prefix to another inside the bucket, as a path move needs: files
 * uploaded from phones or browsers may exist nowhere else. Returns the
 * copies' keys (to delete when the move is undone).
 */
export async function copyChurchMedia(
  bucket: Bucket,
  fromPrefix: string,
  toPrefix: string
): Promise<string[]> {
  const copies: string[] = []
  for (const key of await bucket.list(`${fromPrefix}/media/`)) {
    const copy = `${toPrefix}${key.slice(fromPrefix.length)}`
    await bucket.copy(key, copy)
    copies.push(copy)
  }
  return copies
}
