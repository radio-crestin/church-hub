import { slug } from './slug'
import type { Surface } from '../types'

/** "left wall", "left wall 2", ...; walls, floor and steps get ids made from their final names. */
export function uniqueNames(surfaces: Surface[]): Surface[] {
  const seen = new Map<string, number>()
  return surfaces.map((s) => {
    const count = (seen.get(s.name) ?? 0) + 1
    seen.set(s.name, count)
    const name = count === 1 ? s.name : `${s.name} ${count}`
    const keepsId = s.kind === 'ceiling' || s.kind === 'extra'
    return { ...s, name, id: keepsId ? s.id : slug(name) }
  })
}
