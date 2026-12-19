import type { MeterSet } from './types'

interface MeterWatch {
  sets: ReadonlySet<MeterSet>
  /** The strip the analyser should measure; null leaves it as the console has it. */
  rtaSource: string | null
  /** Points the analyser ahead of every unpinned watcher (a recording keeps measuring what it started on). */
  pinned: boolean
  since: number
}

const watches = new Map<string, MeterWatch>()

/** Who watches meters now (a page on screen, an agent's read, a recording), by an id of theirs; no sets stops the watch. */
export function setMeterWatch(
  id: string,
  sets: MeterSet[],
  rtaSource: string | null = null,
  { pinned = false }: { pinned?: boolean } = {},
): void {
  if (sets.length === 0) watches.delete(id)
  else {
    watches.set(id, {
      sets: new Set(sets),
      rtaSource,
      pinned,
      since: Date.now(),
    })
  }
}

export function clearMeterWatch(id: string): void {
  watches.delete(id)
}

/** Whether anyone watches this set now. */
export function isWatchedByAnyone(set: MeterSet): boolean {
  for (const watch of watches.values()) if (watch.sets.has(set)) return true
  return false
}

export function isWatchingMeters(id: string, set: MeterSet): boolean {
  return watches.get(id)?.sets.has(set) ?? false
}

/** Whether `a` points the analyser rather than `b`: a pinned watch first, then the newest. */
function pointsBefore(a: MeterWatch, b: MeterWatch | null): boolean {
  if (!b) return true
  if (a.pinned !== b.pinned) return a.pinned
  return a.since >= b.since
}

/** What the console has to stream: each set while anyone watches it; a pinned watcher, else the newest, points the analyser. */
export function meterDemand(): {
  levels: boolean
  rta: boolean
  console: boolean
  rtaSource: string | null
} {
  let levels = false
  let rta = false
  let consoleSet = false
  let pointer: MeterWatch | null = null
  for (const watch of watches.values()) {
    levels ||= watch.sets.has('levels')
    consoleSet ||= watch.sets.has('console')
    if (!watch.sets.has('rta')) continue
    rta = true
    if (watch.rtaSource && pointsBefore(watch, pointer)) pointer = watch
  }
  return {
    levels,
    rta,
    console: consoleSet,
    rtaSource: pointer?.rtaSource ?? null,
  }
}
