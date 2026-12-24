import { ENGINE_EFFECTS } from '../../../hostfx/catalog/effectsCatalog'
import { type PlanText, text } from '../../../planText/planText'
import { MAX_INSERTS } from '../../defaults'
import type { Insert } from '../../types'
import type { AiMixingInsert } from '../files/aiMixingSchema'

/** `id`, or its next free number after it: every insert of a chain needs an id of its own. */
function freeId(id: string, taken: Set<string>): string {
  const base = id || 'fx'
  let free = base
  for (let n = 2; taken.has(free); n++) free = `${base}-${n}`
  taken.add(free)
  return free
}

/** An effect Church Hub's mix can't run: an installed plug-in (`vst3:…`, `clap:…`), or one it doesn't have. */
function missingEffect(effect: string, at: string, place: number): PlanText {
  const plugin = /^(vst3|clap):/.exec(effect)?.[1]
  return plugin
    ? text('aiMixing.left.plugin', { format: plugin.toUpperCase(), at, place })
    : text('aiMixing.left.effect', { effect: effect || '?', at })
}

/**
 * A chain of AI Mixing's as Church Hub's: the same effects with the same values, since both run the same built-in
 * ones. An effect, preset or parameter Church Hub doesn't have is left out and said. `keys` names the groups an insert
 * can listen to: AI Mixing lets only a channel's inserts hear one, so a bus (`onBus`) comes without, to sound the same.
 */
export function convertInserts(
  at: string,
  chain: AiMixingInsert[],
  keys: string[],
  onBus = false,
): { inserts: Insert[]; left: PlanText[] } {
  const left: PlanText[] = []
  const taken = new Set<string>()
  const inserts = chain.flatMap((insert, i): Insert[] => {
    const effect = ENGINE_EFFECTS.find((e) => e.id === insert.effect)
    if (!effect) {
      left.push(missingEffect(insert.effect, at, i + 1))
      return []
    }
    const { preset, bypass, keyGroup } = insert
    const hasPreset =
      preset === null || effect.presets.some((p) => p.name === preset)
    if (!hasPreset) {
      left.push(
        text('aiMixing.left.preset', { preset, effect: effect.name, at }),
      )
    }
    const values = Object.entries(insert.params)
    const known = values.filter(([id]) =>
      effect.params.some((p) => p.id === id),
    )
    if (known.length < values.length) {
      const params = values
        .filter((value) => !known.includes(value))
        .map(([id]) => id)
        .join(', ')
      left.push(
        text('aiMixing.left.params', { params, effect: effect.name, at }),
      )
    }
    const key = keyGroup === null ? undefined : keys[keyGroup]
    if (key !== undefined && onBus) {
      left.push(
        text('aiMixing.left.busKey', { effect: effect.name, at, group: key }),
      )
    }
    return [
      {
        id: freeId(insert.id, taken),
        effect: insert.effect,
        preset: hasPreset ? preset : null,
        params: Object.fromEntries(known),
        bypass,
        keyGroup: key !== undefined && !onBus ? keyGroup : null,
      },
    ]
  })
  if (inserts.length > MAX_INSERTS) {
    left.push(
      text('aiMixing.left.tooMany', {
        at,
        count: inserts.length - MAX_INSERTS,
      }),
    )
  }
  return { inserts: inserts.slice(0, MAX_INSERTS), left }
}
