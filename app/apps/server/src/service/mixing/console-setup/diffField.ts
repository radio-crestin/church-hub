import type { DiffGroup } from './types'

export type DiffEntry = DiffGroup['categories'][number]['entries'][number]

/** The field within its strip: `/ch/03/eq/2/g` → `eq/2/g`, `/ch/03/config/name` → `name`. */
export function diffField(e: DiffEntry, strip: string): string {
  const prefix = `/${strip}/`
  const rest = e.address.startsWith(prefix)
    ? e.address.slice(prefix.length)
    : e.address.replace(/^\//, '')
  return rest.replace(/^config\//, '')
}
