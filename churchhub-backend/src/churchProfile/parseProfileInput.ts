import { SyncError } from '../sync/SyncError'
import type { ChurchProfileInput } from './ChurchProfile'

const COUNTRY = /^[A-Z]{2}$/

/** A trimmed text of 1 to `max` characters, or 400 naming the field. */
function text(value: unknown, field: string, max: number): string {
  const trimmed = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
  if (!trimmed || trimmed.length > max) {
    throw new SyncError(400, 'invalid_request', `A ${field} of 1-${max} characters is required`)
  }
  return trimmed
}

/** The owner's church name, city, country and optional slug, checked. */
export function parseProfileInput(body: unknown): ChurchProfileInput {
  const input = (body ?? {}) as Record<string, unknown>
  const country = typeof input.country === 'string' ? input.country.toUpperCase() : ''
  if (!COUNTRY.test(country)) {
    throw new SyncError(400, 'invalid_request', 'country must be an ISO 3166-1 alpha-2 code')
  }
  if (input.slug !== undefined && input.slug !== null && typeof input.slug !== 'string') {
    throw new SyncError(400, 'invalid_slug', 'slug must be a string')
  }
  return {
    name: text(input.name, 'name', 120),
    city: text(input.city, 'city', 80),
    country,
    ...(typeof input.slug === 'string' && input.slug && { slug: input.slug.trim().toLowerCase() }),
  }
}
