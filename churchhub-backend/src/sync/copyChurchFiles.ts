import type { Bucket } from './createBucket'

/** What a church keeps beside its library: each folder holds its files and their index.json. */
const FOLDERS = ['media', 'bibles']

/**
 * Copies the church's media and Bibles from one prefix to another inside
 * the bucket, as a path move needs: files uploaded from phones or browsers
 * may exist nowhere else. Returns the copies' keys (to delete when the
 * move is undone).
 */
export async function copyChurchFiles(
  bucket: Bucket,
  fromPrefix: string,
  toPrefix: string
): Promise<string[]> {
  const copies: string[] = []
  for (const folder of FOLDERS) {
    for (const key of await bucket.list(`${fromPrefix}/${folder}/`)) {
      const copy = `${toPrefix}${key.slice(fromPrefix.length)}`
      await bucket.copy(key, copy)
      copies.push(copy)
    }
  }
  return copies
}
