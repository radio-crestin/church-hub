import { sameValue } from '@church-hub/mixer-osc'

import { byTime } from './byTime'
import type {
  MixerChange,
  ParameterSummary,
  TimelineSource,
  TimelineSummary,
} from './types'
import { formatClock } from '../analysis/formatClock'

function summaryLine(p: ParameterSummary): string {
  const back = sameValue(p.from, p.to) ? ', back where it started' : ''
  const times =
    p.count === 1
      ? `at ${formatClock(p.firstT)}`
      : `${p.count} changes, ${formatClock(p.firstT)}–${formatClock(p.lastT)}`
  return `${p.name}: ${p.fromDisplay} → ${p.toDisplay} (${times}, ${p.sources.join(' + ')}${back})`
}

/** Which parameters changed, how many times, first → last value. */
export function summarizeChanges(changes: MixerChange[]): TimelineSummary {
  const bySource: Partial<Record<TimelineSource, number>> = {}
  const parameters = new Map<string, ParameterSummary>()
  for (const change of byTime(changes)) {
    bySource[change.source] = (bySource[change.source] ?? 0) + 1
    const p = parameters.get(change.address)
    if (!p) {
      parameters.set(change.address, {
        address: change.address,
        name: change.name,
        count: 1,
        from: change.old,
        to: change.new,
        fromDisplay: change.oldDisplay,
        toDisplay: change.newDisplay,
        firstT: change.t,
        lastT: change.t,
        sources: [change.source],
      })
      continue
    }
    p.count++
    p.to = change.new
    p.toDisplay = change.newDisplay
    p.lastT = change.t
    if (!p.sources.includes(change.source)) p.sources.push(change.source)
  }
  const list = [...parameters.values()]
  return {
    changeCount: changes.length,
    bySource,
    parameters: list,
    lines: list.map(summaryLine),
  }
}
