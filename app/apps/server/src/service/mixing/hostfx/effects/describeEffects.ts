import { paramText } from './paramText'
import { round } from './round'
import { EFFECTS_CATALOG } from '../catalog/effectsCatalog'
import type { BuiltInEffect } from '../catalog/types'

function describeParam(p: BuiltInEffect['params'][number]) {
  if (p.meter)
    return { id: p.id, name: p.name, unit: p.unit, meter: true, help: p.help }
  if (p.choices?.length) {
    return {
      id: p.id,
      name: p.name,
      choices: p.choices,
      default: p.choices[p.default],
      help: p.help,
    }
  }
  return {
    id: p.id,
    name: p.name,
    min: round(p.min, 4),
    max: round(p.max, 4),
    default: round(p.default, 4),
    unit: p.unit,
    help: p.help,
  }
}

/** The built-in effects as an agent or a page reads them: what each is for, how to use it, its parameters and presets. */
export function describeEffects(category?: string) {
  return EFFECTS_CATALOG.filter(
    (e) => !category || e.category === category,
  ).map((e) => ({
    id: e.id,
    name: e.name,
    category: e.category,
    description: e.description,
    useFor: e.tags ?? [],
    notes: e.notes ?? '',
    source: e.source ?? '',
    params: e.params.map(describeParam),
    presets: e.presets.map((p) => ({
      name: p.name,
      description: p.description,
      sets: Object.fromEntries(
        p.values.map(([id, v]) => {
          const param = e.params.find((q) => q.id === id)
          return [id, param ? paramText(param, v) : v]
        }),
      ),
    })),
  }))
}
