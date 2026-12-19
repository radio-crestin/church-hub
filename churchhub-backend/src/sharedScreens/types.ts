/**
 * Live updates of the shared screens (src/routes/sharedScreens.ts): what one
 * replica publishes reaches the viewers streaming from any replica.
 */
export interface SharedScreenHub {
  /** Calls `listener` with each message on `channel`; returns the unsubscriber. */
  subscribe(channel: string, listener: (message: string) => void): () => void
  /** Resolves once what is published on `channel` reaches this replica's listeners (Redis subscribes are async). */
  subscribed(channel: string): Promise<void>
  publish(channel: string, message: string): Promise<void>
  /** The viewers streaming `channel` now, on every replica. */
  viewers(channel: string): Promise<number>
}

/** Why a channel stopped: the PC revoked its link, or the link expired. */
export type EndReason = 'revoked' | 'expired'

/** What goes through the hub, as JSON. */
export type HubMessage =
  | { type: 'snapshot'; snapshot: string }
  | { type: 'end'; reason: EndReason }
