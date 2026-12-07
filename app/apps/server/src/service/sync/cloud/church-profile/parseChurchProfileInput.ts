import type { ChurchProfileInput } from './types'

const text = (value: unknown) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''

/**
 * The church's name, city, country and optional slug from a request body,
 * or null when one of the first three is missing. The sync service checks
 * the rest (lengths, the slug's shape and whether it is free).
 */
export function parseChurchProfileInput(
  body: unknown,
): ChurchProfileInput | null {
  if (!body || typeof body !== 'object') return null
  const input = body as Record<string, unknown>
  const name = text(input.name)
  const city = text(input.city)
  const country = text(input.country).toUpperCase()
  const slug = text(input.slug).toLowerCase()
  if (!name || !city || !/^[A-Z]{2}$/.test(country)) return null
  return { name, city, country, ...(slug && { slug }) }
}
