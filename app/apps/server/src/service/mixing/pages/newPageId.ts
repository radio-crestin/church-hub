import { randomBytes } from 'node:crypto'

/** The title's slug (at most 40 characters) and 6 hex digits: `eq-comparison-3fa2c1`. */
export function newPageId(title: string): string {
  const base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '')
  return `${base || 'page'}-${randomBytes(3).toString('hex')}`
}
