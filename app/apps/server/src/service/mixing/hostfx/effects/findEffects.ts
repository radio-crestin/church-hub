import { words } from './words'
import { EFFECTS_CATALOG } from '../catalog/effectsCatalog'

export interface EffectSuggestion {
  id: string
  name: string
  category: string
  /** The preset that fits best (the first when none matches better). */
  preset: { name: string; description: string } | null
  /** The effect's situations the request matched. */
  matched: string[]
  score: number
  notes: string
  /** Where it comes from and its licence. */
  source: string
}

/** The built-in effects (each with its best preset) for a situation in words, best first. */
export function findEffects(situation: string, limit = 3): EffectSuggestion[] {
  const wanted = new Set(words(situation))
  const overlap = (text: string) =>
    [...new Set(words(text))].filter((w) => wanted.has(w))
  return EFFECTS_CATALOG.map((e) => {
    const tags = e.tags ?? []
    const tagHits = tags.filter((tag) => words(tag).every((w) => wanted.has(w)))
    const tagWords = new Set(tags.flatMap(words).filter((w) => wanted.has(w)))
    const titleHits = overlap(`${e.name} ${e.category}`)
    const textHits = overlap(`${e.description} ${e.notes ?? ''}`)
    const score =
      tagHits.reduce((sum, tag) => sum + 2 + 2 * words(tag).length, 0) +
      2 * tagWords.size +
      titleHits.length +
      Math.min(textHits.length, 6)
    const best = e.presets
      .map((p) => ({ p, hits: overlap(`${p.name} ${p.description}`).length }))
      .reduce<{ p: (typeof e.presets)[number]; hits: number } | null>(
        (top, x) => (!top || x.hits > top.hits ? x : top),
        null,
      )
    return {
      id: e.id,
      name: e.name,
      category: e.category,
      score: score + (best?.hits ?? 0),
      preset: best
        ? { name: best.p.name, description: best.p.description }
        : null,
      matched: tagHits.length ? tagHits : [...tagWords],
      notes: e.notes ?? '',
      source: e.source ?? '',
    }
  })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}
