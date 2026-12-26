import { SyncError } from '../sync/SyncError'
import { TITLE_MAX_LENGTH, URL_MAX_LENGTH, VIDEO_ID_PATTERN } from './constants'
import type { ChurchVideo } from './types'

const refuse = (message: string) => new SyncError(400, 'invalid_request', message)

/** A video's id as the address gives it, or 404: no such video. */
export function readVideoId(id: string | undefined): string {
  if (id && VIDEO_ID_PATTERN.test(id)) return id
  throw new SyncError(404, 'not_found', 'No such video')
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])

/** An address a visitor's browser may load: https, or http on this very computer (tests). */
function readUrl(value: unknown, field: string): string {
  const url = typeof value === 'string' ? URL.parse(value) : null
  const allowed = url?.protocol === 'https:' || (url?.protocol === 'http:' && LOOPBACK.has(url.hostname))
  if (!url || !allowed || url.username || url.password) throw refuse(`${field} must be an https URL`)
  if (url.href.length > URL_MAX_LENGTH) throw refuse(`${field} is too long`)
  return url.href
}

function readTime(value: unknown, field: string): number {
  if (Number.isSafeInteger(value) && (value as number) > 0) return value as number
  throw refuse(`${field} must be epoch milliseconds`)
}

/** The video the church PC publishes, checked. */
export function parseVideo(id: string, body: unknown): ChurchVideo {
  const input = (body ?? {}) as Record<string, unknown>
  if (typeof input.title !== 'string') throw refuse('title must be text')
  const startedAt = readTime(input.startedAt, 'startedAt')
  const endedAt = input.endedAt == null ? null : readTime(input.endedAt, 'endedAt')
  if (endedAt !== null && endedAt < startedAt) throw refuse('endedAt must not be before startedAt')
  return {
    id,
    title: input.title.trim().slice(0, TITLE_MAX_LENGTH),
    startedAt,
    endedAt,
    hlsUrl: readUrl(input.hlsUrl, 'hlsUrl'),
    posterUrl: input.posterUrl == null ? null : readUrl(input.posterUrl, 'posterUrl'),
  }
}
