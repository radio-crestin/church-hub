import type { FxParamDef } from '@church-hub/mixer-osc'

/** Dual effects' sides: FAC1M works on the middle and the sides of a stereo pair, the others on two channels. */
const sidesOf = (type: string) =>
  type === 'FAC1M' ? ['Mid', 'Side'] : ['A', 'B']

/**
 * Each parameter's name, told apart where the effect repeats it: a dual
 * effect's two sides ("Gain A", "Gain B"), a combinator's bands ("BdLock 3").
 * Behringer's list names them alike; X AIR Edit shows them side by side.
 */
export function modelParamLabels(type: string, defs: FxParamDef[]): string[] {
  const names = defs.map((def) => def.name.replace(/\s+/g, ' ').trim())
  const counts = new Map<string, number>()
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
  const seen = new Map<string, number>()
  return names.map((name) => {
    const count = counts.get(name) ?? 1
    if (count === 1) return name
    const nth = seen.get(name) ?? 0
    seen.set(name, nth + 1)
    return count === 2 ? `${name} ${sidesOf(type)[nth]}` : `${name} ${nth + 1}`
  })
}
