/** The slot the effects browser adds to: chosen on the Stream view, read by the browser pane beside it. */
let target: string | null = null
const listeners = new Set<() => void>()

export const targetSlot = {
  get: () => target,
  set: (next: string | null) => {
    if (next === target) return
    target = next
    for (const listener of listeners) listener()
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}
