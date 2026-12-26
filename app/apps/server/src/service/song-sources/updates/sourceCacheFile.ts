import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

import { getDatabasePath } from '../../../utils/paths'

/**
 * What a check keeps per source: the songs the library lacks (see
 * lackingSongsFile), the songs it changed, and the changes the user turned
 * down.
 */
const CACHE_KINDS = ['lacking', 'changed', 'kept'] as const
type CacheKind = (typeof CACHE_KINDS)[number]
const EXTENSIONS = ['json', 'sqlite'] as const

/** Next to the database, so another database never reads them. */
export const sourceCacheFile = (
  kind: CacheKind,
  sourceId: string,
  extension: (typeof EXTENSIONS)[number] = 'json',
) =>
  join(
    dirname(getDatabasePath()),
    'song-sources',
    kind,
    `${encodeURIComponent(sourceId)}.${extension}`,
  )

/** Whole or not at all: a check may be stopped at any moment. */
export function writeSourceCache(
  kind: 'changed' | 'kept',
  sourceId: string,
  value: unknown[],
): void {
  const file = sourceCacheFile(kind, sourceId)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(`${file}.part`, JSON.stringify(value))
  renameSync(`${file}.part`, file)
}

export function readSourceCache<T>(
  kind: 'changed' | 'kept',
  sourceId: string,
): T[] {
  const file = sourceCacheFile(kind, sourceId)
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T[]) : []
}

/** Lets go of everything kept for a source that is no more. */
export function removeSourceCaches(sourceId: string): void {
  for (const kind of CACHE_KINDS) {
    for (const extension of EXTENSIONS) {
      rmSync(sourceCacheFile(kind, sourceId, extension), { force: true })
    }
  }
}
