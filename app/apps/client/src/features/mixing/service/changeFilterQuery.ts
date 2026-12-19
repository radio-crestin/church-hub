import type { ChangeFilter } from '../types'

/** The filter as the routes' query: `&source=operator,ai&target=channel:3&since=…`. */
export function changeFilterQuery(filter: ChangeFilter = {}): string {
  const parts: string[] = []
  if (filter.sources?.length) parts.push(`source=${filter.sources.join(',')}`)
  if (filter.targets?.length) {
    parts.push(`target=${filter.targets.map(encodeURIComponent).join(',')}`)
  }
  if (filter.since !== undefined)
    parts.push(`since=${Math.floor(filter.since)}`)
  if (filter.until !== undefined) parts.push(`until=${Math.ceil(filter.until)}`)
  if (filter.mixers?.length) {
    parts.push(`mixer=${filter.mixers.map(encodeURIComponent).join(',')}`)
  }
  return parts.map((part) => `&${part}`).join('')
}
