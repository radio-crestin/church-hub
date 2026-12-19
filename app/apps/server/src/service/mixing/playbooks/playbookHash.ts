import { createHash } from 'node:crypto'

/** A built-in's version: sha256 of its markdown, the first 16 hex digits. */
export function playbookHash(markdown: string): string {
  return createHash('sha256').update(markdown).digest('hex').slice(0, 16)
}
