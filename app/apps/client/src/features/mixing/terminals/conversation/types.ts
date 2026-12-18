/** A conversation as the server sends it (service/mixing/terminals/conversation/types.ts). */
export type SessionMode = 'conversation' | 'terminal'

export interface AgentQuestion {
  question: string
  header: string
  options: { label: string; description: string }[]
  multiSelect: boolean
}

export type ConversationItem =
  | { id: string; kind: 'user'; text: string; files: string[] }
  | { id: string; kind: 'text'; text: string }
  | { id: string; kind: 'thinking'; text: string }
  | {
      id: string
      kind: 'tool'
      name: string
      detail: string
      output: string | null
      status: 'running' | 'done' | 'failed'
    }
  | {
      id: string
      kind: 'ask'
      requestId: string
      name: string
      detail: string
      canAlways: boolean
      status: 'pending' | 'allowed' | 'denied' | 'cancelled'
    }
  | {
      id: string
      kind: 'question'
      requestId: string
      questions: AgentQuestion[]
      answers: Record<string, string> | null
      status: 'pending' | 'answered' | 'cancelled'
    }
  | {
      id: string
      kind: 'end'
      ok: boolean
      error: string | null
      seconds: number
    }
  | { id: string; kind: 'notice'; text: string }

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
  | { t: 'exit'; code: number | null }
  | { t: 'closed' }
  | { t: 'replaced' }
  | { t: 'error'; message: string }

/** What a conversation's viewer sends. */
export type ConversationRequest =
  | { t: 'say'; text: string; files: string[] }
  | { t: 'answer'; requestId: string; allow: boolean; always?: boolean }
  | { t: 'answer'; requestId: string; answers: Record<string, string> }
  | { t: 'stop' }
