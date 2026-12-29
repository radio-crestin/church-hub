import type { ShownUi } from '../../question-ui/types'
import type { MixerKind } from '../../types'
/** What a question asked during a playbook is about. */
export interface QuestionContext {
  playbookTitle?: string
  step?: number
  stepTitle?: string
  mixer?: MixerKind
}

/** A conversation as the server sends it (service/mixing/terminals/conversation/types.ts). */
export type SessionMode = 'conversation' | 'terminal'

export interface AgentQuestion {
  question: string
  header: string
  options: { label: string; description: string }[]
  multiSelect: boolean
  /** A component shown with it (ask_user's `ui`). */
  ui?: ShownUi
}

export type ConversationItem =
  | { id: string; kind: 'user'; text: string; files: string[] }
  | { id: string; kind: 'text'; text: string }
  | { id: string; kind: 'thinking'; text: string }
  /** A component the agent shows as an explanation (show_ui), with its words. */
  | { id: string; kind: 'ui'; text: string; ui: ShownUi }
  | {
      id: string
      kind: 'tool'
      name: string
      detail: string
      output: string | null
      status: 'running' | 'done' | 'failed'
      /** One of Church Hub's own tools that can write to a mixer. */
      writesMixer?: true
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
      /** The playbook step it is about (asked with ask_user). */
      context?: QuestionContext
    }
  | {
      id: string
      kind: 'playbook'
      playbookId: string
      playbookTitle: string
      step: number
      totalSteps: number
      stepTitle: string
      status: 'step-done' | 'skipped' | 'done' | 'failed' | 'stopped'
      mixer: MixerKind | null
      /** What the step found, in the agent's words. */
      note: string | null
    }
  | {
      id: string
      kind: 'end'
      ok: boolean
      /** The agent's own words for why it ended badly. */
      error: string | null
      /** Church Hub's reason (`terminals.conversation.endErrors.*`), when the agent gave no words. */
      errorKey?: 'maxTurns' | 'maxBudget' | 'stopped' | 'notStarted'
      seconds: number
    }
  | {
      id: string
      kind: 'notice'
      text: string
      /** Church Hub's own line (`terminals.conversation.notices.*`), in place of `text`. */
      key?:
        | 'terminalWork'
        | 'codexRefused'
        | 'codexNoThread'
        | 'codexFailed'
        | 'audioSent'
        | 'listening'
        | 'listeningSolo'
      /** What the line names (`{{seconds}}`, …). */
      values?: Record<string, string>
    }

export type ConversationControl =
  | {
      t: 'conversation'
      items: ConversationItem[]
      busy: boolean
      canInput: boolean
      running: boolean
    }
  | { t: 'item'; item: ConversationItem }
  | { t: 'delta'; id: string; text: string }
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
