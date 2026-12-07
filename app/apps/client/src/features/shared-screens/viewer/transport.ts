import type { SharedScreenSnapshot } from '../types'

/** Why a shared screen stopped: revoked by the church, or its link expired. */
export type EndReason = 'revoked' | 'expired'

/** What a way of watching (the relay, the PC directly) reports. */
export interface TransportEvents {
  onSnapshot: (snapshot: SharedScreenSnapshot) => void
  onEnd: (reason: EndReason) => void
  /** Connected: snapshots come this way now. */
  onUp: () => void
  /** Lost: it tries again by itself. */
  onDown: () => void
}

export interface Transport {
  /** Tries again at once (the network came back, the page was shown again). */
  wake: () => void
  stop: () => void
}
