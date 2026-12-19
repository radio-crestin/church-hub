/** How long a fault stays on its slot's notice. */
const SHOWN_MS = 10 * 60_000

const faults = new Map<string, Map<string, number>>()

/** The engine silenced and reset an effect whose output went NaN or infinite (`fx.effectFault`). */
export function recordEffectFault(slotId: string, effectId: string): void {
  const slot = faults.get(slotId) ?? new Map<string, number>()
  slot.set(effectId, Date.now())
  faults.set(slotId, slot)
}

/** The slot's effects that went NaN or infinite in the last ten minutes. */
export function recentEffectFaults(slotId: string): string[] {
  const since = Date.now() - SHOWN_MS
  return [...(faults.get(slotId) ?? [])]
    .filter(([, at]) => at >= since)
    .map(([effectId]) => effectId)
}
