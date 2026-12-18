import { type DiffEntry, diffField } from './diffField'
import { entryRisk, stripRisks } from './stripRisks'
import type { ConsolePlan, DiffGroup } from './types'

/** Characters the lines may take before a strip's routine fields are folded into counts per section. */
const DIFF_BUDGET = 10_000

/** Fields that say which strip this is: kept in a folded line. */
const IDENTITY = new Set(['name', 'source', 'insrc'])

export interface DiffSummary {
  count: number
  strips: number
  highRisk: number
  /** One line per changed strip, the high-risk ones first, marked "!". */
  lines: string[]
  key: string
}

/** Raw .scn values, numbers trimmed (`-60.0` → `-60`, `+3.00` → `+3`); names stay quoted. */
function value(v: string | number | null): string {
  if (v === null) return '—'
  const text = String(v)
  if (!/^[+-]?\d+(\.\d+)?$/.test(text)) return text
  return (
    (text.startsWith('+') ? '+' : '') +
    String(Math.round(Number(text) * 100) / 100)
  )
}

/**
 * The diff as one line per changed strip, high-risk lines first ("!" and why
 * in brackets), e.g. `ch/03 "Vox 2": name "BV1">"Vox 2", eq/2/g -3.75>0`.
 * Past the budget, the longest strips keep their name, source and risky
 * fields and count the rest per section (`+ eq 6, sends 14`).
 */
export function summarizeDiff(
  groups: DiffGroup[],
  plan: ConsolePlan,
): DiffSummary {
  const strips = groups.map((g) => {
    const token = (e: DiffEntry) =>
      `${diffField(e, g.strip)} ${value(e.oldValue)}>${value(e.newValue)}`
    const entries = g.categories.flatMap((c) => c.entries)
    const risks = stripRisks(g, plan)
    const head = `${risks.length ? '! ' : ''}${g.strip}${g.stripName ? ` "${g.stripName}"` : ''}${risks.length ? ` [${risks.join(', ')}]` : ''}: `
    const full = head + entries.map(token).join(', ')
    const kept = entries.filter(
      (e) => entryRisk(e, g.strip) || IDENTITY.has(diffField(e, g.strip)),
    )
    const counts = g.categories.flatMap((c) => {
      const rest = c.entries.filter((e) => !kept.includes(e)).length
      return rest ? [`${c.category} ${rest}`] : []
    })
    const folded =
      head +
      [
        kept.map(token).join(', '),
        counts.length ? `+ ${counts.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('; ')
    return { risks, full, folded, text: full }
  })
  let total = strips.reduce((n, s) => n + s.text.length, 0)
  const bySaving = [...strips].sort(
    (a, b) =>
      b.full.length - b.folded.length - (a.full.length - a.folded.length),
  )
  for (const s of bySaving) {
    if (total <= DIFF_BUDGET) break
    if (s.folded.length >= s.full.length) continue
    total -= s.full.length - s.folded.length
    s.text = s.folded
  }
  const risky = strips.filter((s) => s.risks.length)
  return {
    count: groups.reduce((n, g) => n + g.count, 0),
    strips: groups.length,
    highRisk: risky.length,
    lines: [...risky, ...strips.filter((s) => !s.risks.length)].map(
      (s) => s.text,
    ),
    key: 'One line per changed strip: field old>new (raw console values, -oo = off). "+ eq 6" = 6 more EQ fields, listed with verbose: true. Lines starting with ! are high risk and come first: [why] says what to check with the user.',
  }
}
