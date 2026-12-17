import type { MeterSet } from './types'

interface MeterWatch {
  sets: ReadonlySet<MeterSet>
  /** The strip the analyser should measure; null leaves it as the console has it. */
  rtaSource: string | null
  since: number
}

const watches = new Map<string, MeterWatch>()

/** Who watches meters now (a page on screen, an agent's read, a recording), by an id of theirs; no sets stops the watch. */
export function setMeterWatch(
  id: string,
  sets: MeterSet[],
  rtaSource: string | null = null,
): void {
  if (sets.length === 0) watches.delete(id)
  else watches.set(id, { sets: new Set(sets), rtaSource, since: Date.now() })
}

export function clearMeterWatch(id: string): void {
  watches.delete(id)
}

export function isWatchingMeters(id: string, set: MeterSet): boolean {
  return watches.get(id)?.sets.has(set) ?? false
}

/** What the console has to stream: levels or the analyser while anyone watches them; the newest watcher points the analyser. */
export function meterDemand(): {
  levels: boolean
  rta: boolean
  rtaSource: string | null
} {
  let levels = false
  let rta = false
  let newest: MeterWatch | null = null
  for (const watch of watches.values()) {
    levels ||= watch.sets.has('levels')
    if (!watch.sets.has('rta')) continue
    rta = true
    if (watch.rtaSource && (!newest || watch.since >= newest.since)) {
      newest = watch
    }
  }
  return { levels, rta, rtaSource: newest?.rtaSource ?? null }
}
