import type { MixDiffEntry } from '../../scenes/types'
import type { MixParam, MixTarget } from '../../types'
import { mixTargetKey } from '../mixValueKey'

/** A diff's entries of one section of a strip (`eq`, `dynamics`, `mix`). */
export interface DiffSection {
  section: string
  entries: MixDiffEntry[]
}

/** A diff's entries of one strip, by section. */
export interface DiffStrip {
  /** The strip's key: `channel:3`, `bus:1`, `main`, `console`. */
  strip: string
  sections: DiffSection[]
}

/** The first part of a parameter's path, as AI Mixing named its sections. */
const SECTIONS: Record<string, string> = {
  level: 'mix',
  on: 'mix',
  mix: 'mix',
  name: 'config',
  color: 'config',
  config: 'config',
  preamp: 'input',
  delay: 'input',
  dyn: 'dynamics',
  grp: 'groups',
  par: 'fx',
}

/** The section a parameter belongs to, the same names osc_backup_restore's `categories` take. */
function sectionOf(target: MixTarget, param: MixParam): string {
  if (target.kind === 'console') return 'console'
  if (target.kind === 'send') return 'sends'
  if (target.kind === 'headamp') return 'input'
  const head = param.split('/')[0]!
  return SECTIONS[head] ?? head
}

/**
 * A diff grouped per strip and section, in the order the strips first
 * appear: what an agent reads as "channel 3: EQ …, dynamics …".
 * AI Mixing: osc_diff_changes, osc_backup_diff (grouped).
 */
export function groupDiff(entries: MixDiffEntry[]): DiffStrip[] {
  const strips = new Map<string, Map<string, MixDiffEntry[]>>()
  for (const entry of entries) {
    const strip = mixTargetKey(entry.target)
    const sections = strips.get(strip) ?? new Map<string, MixDiffEntry[]>()
    strips.set(strip, sections)
    const section = sectionOf(entry.target, entry.param)
    sections.set(section, [...(sections.get(section) ?? []), entry])
  }
  return [...strips].map(([strip, sections]) => ({
    strip,
    sections: [...sections].map(([section, list]) => ({
      section,
      entries: list,
    })),
  }))
}
