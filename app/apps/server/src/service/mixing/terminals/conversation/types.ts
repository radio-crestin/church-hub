import type { MixerKind } from '../../mixers/types'
import type { ShownUi } from '../../question-ui/types'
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
  /** A component shown with it (ask_user's `ui`): a mic placement, a slider, the agent's own… */
  ui?: ShownUi
}

/** What a question asked during a playbook is about: shown on its card. */
export interface QuestionContext {
  playbookTitle?: string
  step?: number
  stepTitle?: string
  /** The mixer the answer acts on (CH-324's MixerRef kinds). */
  mixer?: MixerKind
}

/** A playbook step the agent finished, skipped or the playbook's end, as the chat shows it. */
export type PlaybookItemStatus =
  | 'step-done'
  | 'skipped'
  | 'done'
  | 'failed'
  | 'stopped'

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
      /** One of Church Hub's own tools that can write to a mixer. */
      writesMixer?: true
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
      /** The playbook step it is about (asked with ask_user). */
      context?: QuestionContext
    }
  | {
      id: string
      kind: 'ui'
      /** What the agent says with it ('' for none). */
      text: string
      /** A component shown as an explanation (show_ui). */
      ui: ShownUi
    }
  | {
      id: string
      kind: 'playbook'
      playbookId: string
      playbookTitle: string
      step: number
      totalSteps: number
      stepTitle: string
      status: PlaybookItemStatus
      mixer: MixerKind | null
      /** What the step found, in the agent's words. */
      note: string | null
    }
  | {
      id: string
      kind: 'end'
      ok: boolean
      /** The agent's own words for why it ended badly; null when it gave none. */
      error: string | null
      /** Church Hub's reason, shown in the viewer's language, when the agent gave no words. */
      errorKey?: EndErrorKey
      seconds: number
    }
  | {
      id: string
      kind: 'notice'
      /** The agent's or the program's own words ('' when `key` says it). */
      text: string
      /** Church Hub's own line, shown in the viewer's language. */
      key?: NoticeKey
      /** What the line names (`{{seconds}}`, …). */
      values?: Record<string, string>
    }

/** Church Hub's reasons a turn ended badly (`terminals.conversation.endErrors.*`). */
export type EndErrorKey = 'maxTurns' | 'maxBudget' | 'stopped' | 'notStarted'

/** Church Hub's own notices (`terminals.conversation.notices.*`). */
export type NoticeKey =
  | 'terminalWork'
  | 'codexRefused'
  | 'codexNoThread'
  | 'codexFailed'
  | 'audioSent'
  | 'listening'
  | 'listeningSolo'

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
  /** More words of a text item, appended to what the viewer has. */
  | { t: 'delta'; id: string; text: string }
  | { t: 'busy'; busy: boolean }
