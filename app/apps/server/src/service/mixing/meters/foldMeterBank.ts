import type { MeterBankData } from '@church-hub/mixer-osc'

import type { GainReduction } from './types'

/** One strip's loudest level per side since the last frame. */
export interface HeldLevel {
  left: number
  right?: number
}

const LEVEL_CATEGORIES: ReadonlySet<string> = new Set([
  'input',
  'bus',
  'matrix',
  'main',
])

/** The categories that are a gain reduction, by the field they fill (the automixer's gains are one too). */
const REDUCTIONS: Record<string, keyof GainReduction> = {
  gate: 'gate',
  compressor: 'comp',
  console_automix: 'automix',
}

/** Mono sums the console meters (`main/m`) that no strip shows. */
const IGNORED = new Set(['main/m'])

const round = (db: number) => Math.round(Math.max(-90, db) * 10) / 10

/**
 * Folds a meter bank into the strips' held levels (loudest wins) and gain
 * reduction (deepest wins). Inputs read pre-fader, buses and the main after
 * their fader; a stereo strip's `/L` and `/R` stay apart. `categories`: the
 * level categories taken (the console's other meters fold their own).
 */
export function foldMeterBank(
  bank: MeterBankData,
  levels: Map<string, HeldLevel>,
  reduction: Map<string, GainReduction>,
  categories: ReadonlySet<string> = LEVEL_CATEGORIES,
): void {
  for (const { label, category, sample } of bank.channels) {
    const db = round(sample.db)
    const key = REDUCTIONS[category]
    if (key) {
      const strip = label.replace(/^(gate|comp)\//, '')
      const held = reduction.get(strip) ?? {}
      held[key] = Math.min(held[key] ?? 0, Math.min(0, db))
      reduction.set(strip, held)
      continue
    }
    if (!categories.has(category) || IGNORED.has(label)) continue
    const side = /\/([LR])$/.exec(label)?.[1]
    const strip = side ? label.slice(0, -2) : label
    const held = levels.get(strip) ?? { left: -90 }
    if (side === 'R') held.right = Math.max(held.right ?? -90, db)
    else held.left = Math.max(held.left, db)
    levels.set(strip, held)
  }
}
