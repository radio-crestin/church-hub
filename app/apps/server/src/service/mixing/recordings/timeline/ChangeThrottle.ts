import { sameValue } from '@church-hub/mixer-osc'

export interface ThrottledChange {
  address: string
  old: string | null
  new: string
}

interface AddressState<T> {
  lastEmittedAt: number
  pending: T | null
  timer: ReturnType<typeof setTimeout> | null
}

/** At most one point per parameter this often while it is dragged. */
export const DRAG_POINT_MS = 100

/**
 * Keeps a recording's mixer timeline small while a fader is dragged: per parameter, the first move is kept, then at
 * most one point every `intervalMs`, and the last value always lands (at most `intervalMs` late). Merged points keep
 * the chain intact: each one's old value is the previous kept point's new value.
 */
export class ChangeThrottle<T extends ThrottledChange> {
  private addresses = new Map<string, AddressState<T>>()

  constructor(
    private readonly emit: (change: T) => void,
    private readonly intervalMs = DRAG_POINT_MS,
    private readonly now: () => number = Date.now,
  ) {}

  push(change: T): void {
    const state = this.addresses.get(change.address) ?? {
      lastEmittedAt: -Infinity,
      pending: null,
      timer: null,
    }
    this.addresses.set(change.address, state)
    if (state.pending) {
      state.pending = { ...change, old: state.pending.old }
      return
    }
    const wait = state.lastEmittedAt + this.intervalMs - this.now()
    if (wait <= 0) {
      this.emitNow(state, change)
      return
    }
    state.pending = change
    state.timer = setTimeout(() => this.flushAddress(state), wait)
    state.timer.unref?.()
  }

  /** Emits every point still waiting (when the recording stops). */
  flush(): void {
    for (const state of this.addresses.values()) this.flushAddress(state)
  }

  private flushAddress(state: AddressState<T>): void {
    if (state.timer) clearTimeout(state.timer)
    state.timer = null
    const pending = state.pending
    state.pending = null
    if (pending && !sameValue(pending.old, pending.new)) {
      this.emitNow(state, pending)
    }
  }

  private emitNow(state: AddressState<T>, change: T): void {
    state.lastEmittedAt = this.now()
    this.emit(change)
  }
}
