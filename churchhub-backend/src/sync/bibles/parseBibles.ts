import { SyncError } from '../SyncError'
import type { ChurchBible } from './bibleIndex'

/** A church's translations: a handful, and never the whole of a Bible site. */
const MAX_BIBLES = 60
/** One gzipped translation (about 1.5 MiB, with its notes at most a few). */
export const MAX_BIBLE_BYTES = 8 * 1024 * 1024
const MAX_TEXT = 200
const HASH = /^[0-9a-f]{64}$/

function invalid(message: string): never {
  throw new SyncError(400, 'invalid_request', message)
}

function text(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim() || value.length > MAX_TEXT) {
    invalid(`Invalid ${field}`)
  }
  return value
}

/** The body of `POST bibles`: every translation the church PC holds. */
export function parseBibles(body: unknown): ChurchBible[] {
  const bibles = (body as { bibles?: unknown } | null)?.bibles
  if (!Array.isArray(bibles)) invalid('bibles must be an array')
  if (bibles.length > MAX_BIBLES) invalid(`At most ${MAX_BIBLES} bibles`)
  return bibles.map((raw) => {
    const bible = raw as Partial<ChurchBible> | null
    if (typeof bible?.hash !== 'string' || !HASH.test(bible.hash)) invalid('Invalid hash')
    const { id, size } = bible
    if (!Number.isSafeInteger(id) || (id as number) <= 0) invalid('Invalid id')
    if (!Number.isSafeInteger(size) || (size as number) <= 0 || (size as number) > MAX_BIBLE_BYTES) {
      invalid('Invalid size')
    }
    return {
      id: id as number,
      name: text(bible.name, 'name'),
      abbreviation: text(bible.abbreviation, 'abbreviation'),
      language: text(bible.language, 'language'),
      hash: bible.hash,
      size: size as number,
    }
  })
}
