import type { ChosenEffect } from './chooseEffect'
import type { ChainEffect } from '../types'

/** A readable id, unique in the chain: the effect's id or the plug-in's name ("plate", "plate-2", "valhallaroom"). */
export function newEffectId(
  chain: ChainEffect[],
  chosen: ChosenEffect,
): string {
  const base =
    (chosen.builtIn?.id ?? chosen.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'effect'
  const taken = new Set(chain.map((e) => e.id))
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}-${n}`)) n++
  return `${base}-${n}`
}
