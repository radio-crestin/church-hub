import { churchOfSource } from '../library/churchOfSource'
import { isSourceId } from '../library/isSourceId'
import { SyncError } from '../sync/SyncError'
import type {
  PublicContent,
  PublicProgram,
  PublicSource,
} from './PublicContent'

const MAX_SOURCES = 10
const MAX_PROGRAMS = 10
const MAX_ITEMS = 150
const DATE = /^\d{4}-\d{2}-\d{2}$/

const invalid = (message: string) =>
  new SyncError(400, 'invalid_request', message)

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw invalid(`${field} must be a text of 1-${max} characters`)
  }
  return value.trim()
}

function list(value: unknown, field: string, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) {
    throw invalid(`${field} must be a list of at most ${max}`)
  }
  return value
}

/** A share of this church's (403 for another's: it can't publish those). */
function source(value: unknown, churchId: string): PublicSource {
  const input = (value ?? {}) as Record<string, unknown>
  const sourceId = typeof input.sourceId === 'string' ? input.sourceId : ''
  if (!isSourceId(sourceId)) throw invalid('Invalid sourceId')
  if (churchOfSource(sourceId) !== churchId) {
    throw new SyncError(403, 'forbidden', 'The library is not this church’s')
  }
  return { sourceId, name: text(input.name, 'name', 120) }
}

function program(value: unknown): PublicProgram {
  const input = (value ?? {}) as Record<string, unknown>
  const date = input.date ?? null
  if (date !== null && (typeof date !== 'string' || !DATE.test(date))) {
    throw invalid('date must be YYYY-MM-DD or null')
  }
  return {
    title: text(input.title, 'title', 200),
    date,
    items: list(input.items ?? [], 'items', MAX_ITEMS).map((item) => ({
      title: text((item as Record<string, unknown>)?.title, 'item title', 300),
    })),
  }
}

/**
 * What a church publishes on its page, checked: only its own song
 * libraries, and programs as plain titles (bounded, so the page stays
 * small). Anything else is refused, never stored.
 */
export function parsePublicContent(body: unknown, churchId: string): PublicContent {
  const input = (body ?? {}) as Record<string, unknown>
  return {
    sources: list(input.sources ?? [], 'sources', MAX_SOURCES).map((value) =>
      source(value, churchId)
    ),
    programs: list(input.programs ?? [], 'programs', MAX_PROGRAMS).map(program),
  }
}
