import type { Insert } from '../types'

/** An id for a new insert no other insert of its chain has: the effect's id, then `-2`, `-3`… */
export function freshInsertId(chain: Insert[], base: string): string {
  const taken = new Set(chain.map((insert) => insert.id))
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}-${n}`)) n++
  return `${base}-${n}`
}
