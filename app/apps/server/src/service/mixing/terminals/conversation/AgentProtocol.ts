import type { ConversationAnswer, ConversationItem } from './types'

/** What a protocol may do to its conversation. */
export interface ConversationHost {
  /** Adds an item, or replaces the one with its id. */
  upsert: (item: ConversationItem) => void
  /** More words of a text item (created when new): only the words go to viewers. */
  append: (id: string, text: string) => void
  item: (id: string) => ConversationItem | undefined
  /** A turn runs (true) or ended (false). */
  setBusy: (busy: boolean) => void
  /** One JSON line to the agent's stdin. */
  write: (message: unknown) => void
  /** The agent named its session (Codex's thread). */
  setAgentSessionId: (id: string) => void
}

/** How one agent's headless mode is spoken: Claude Code's stream-json or Codex's app server. */
export interface AgentProtocol {
  /** The process started: say hello if the protocol wants it. */
  start: () => void
  /** One line of the agent's stdout. */
  onLine: (line: string) => void
  say: (text: string, files: string[]) => boolean
  answer: (answer: ConversationAnswer) => boolean
  stop: () => void
  /**
   * An audio clip for the agent to hear itself, in the turn running now (Codex on an audio model: the clip goes in
   * as audio). False when this agent can't hear one: the caller has it heard elsewhere.
   */
  hear?: (path: string, text: string) => boolean
  /** The process ended: prompts still waiting can no longer be answered. */
  ended: () => void
}
