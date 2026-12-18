import type { PlaybookCheckId } from './checkIds'

/** One check as Church Hub reads it now. */
export interface PlaybookCheck {
  id: PlaybookCheckId
  ok: boolean
  /** What it saw, for the agent: "X Air 18 connected", "no room speakers yet". */
  detail: string
}
