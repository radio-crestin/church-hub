/** How a session is shown: a conversation (the agent run headless) or its own terminal. */
export type SessionMode = 'conversation' | 'terminal'

export const SESSION_MODES: readonly SessionMode[] = [
  'conversation',
  'terminal',
]

/** One question an agent asks (Claude Code's AskUserQuestion). */
export interface AgentQuestion {
  question: string
  header: string
  options: { label: string; description: string }[]
  multiSelect: boolean
}

/**
 * One thing in a conversation, as every viewer draws it: what the person
 * wrote, the agent's words and thinking, a tool it ran, a permission it
 * asks for, a question, the end of a turn, or a notice from Church Hub.
 * Items are sent again whole when they change (a tool finishing).
 */
export type ConversationItem =
  | { id: string; kind: 'user'; text: string; files: string[] }
  | { id: string; kind: 'text'; text: string }
  | { id: string; kind: 'thinking'; text: string }
  | {
      id: string
      kind: 'tool'
      /** The tool's name as the agent has it (`Bash`, `mcp__church-hub__set_fader`). */
      name: string
      /** Its input in one line: a command, a file, the call's arguments. */
      detail: string
      /** Its result, cut to TOOL_OUTPUT_MAX characters; null while it runs. */
      output: string | null
      status: 'running' | 'done' | 'failed'
    }
  | {
      id: string
      kind: 'ask'
      requestId: string
      name: string
      detail: string
      /** "Allow always" is offered (the agent suggested a rule). */
      canAlways: boolean
      status: 'pending' | 'allowed' | 'denied' | 'cancelled'
    }
  | {
      id: string
      kind: 'question'
      requestId: string
      questions: AgentQuestion[]
      /** Question text → the chosen labels, comma separated. */
      answers: Record<string, string> | null
      status: 'pending' | 'answered' | 'cancelled'
    }
  | {
      id: string
      kind: 'end'
      ok: boolean
      /** Why it ended badly (an error, stopped); null when it went well. */
      error: string | null
      seconds: number
    }
  | { id: string; kind: 'notice'; text: string }

/** What a viewer answers to an `ask` or `question` item. */
export type ConversationAnswer =
  | { requestId: string; allow: boolean; always?: boolean }
  | { requestId: string; answers: Record<string, string> }

/** What a conversation sends its viewers, beside the terminal's own control messages. */
export type ConversationControl =
  | {
      t: 'conversation'
      items: ConversationItem[]
      busy: boolean
      canInput: boolean
      running: boolean
    }
  | { t: 'item'; item: ConversationItem }
  | { t: 'busy'; busy: boolean }
