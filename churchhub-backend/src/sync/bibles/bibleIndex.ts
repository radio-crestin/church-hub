import type { Bucket } from '../createBucket'

/** One of the church's Bible translations: `<prefix>/bibles/<hash>`, gzipped JSON. */
export interface ChurchBible {
  /** Its row on the church PC, the same on its other devices. */
  id: number
  name: string
  abbreviation: string
  language: string
  /** sha256 of the gzipped file, hex. */
  hash: string
  /** The gzipped file's bytes. */
  size: number
}

/**
 * `<prefix>/bibles/index.json`: the translations the church PC holds, whole.
 * Written by the church PC's word only, so one writer.
 */
export interface BibleIndex {
  version: 1
  /** In the PC's order: the one it reads from first. */
  bibles: ChurchBible[]
}

export const bibleKey = (prefix: string, hash: string) => `${prefix}/bibles/${hash}`
export const bibleIndexKey = (prefix: string) => `${prefix}/bibles/index.json`

export async function readBibleIndex(bucket: Bucket, prefix: string): Promise<BibleIndex> {
  const object = await bucket.get(bibleIndexKey(prefix))
  if (!object) return { version: 1, bibles: [] }
  return JSON.parse(new TextDecoder().decode(object.bytes)) as BibleIndex
}
