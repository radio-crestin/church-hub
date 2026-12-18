/** Built-in ships with Church Hub; customized is the user's edit of one; user is their own. */
export type PlaybookSource = 'built-in' | 'user' | 'customized'

/** One playbook as list_playbooks lists it. */
export interface PlaybookSummary {
  id: string
  title: string
  description: string
  equipment: string[]
  estimatedTime?: string
  stepCount: number
  source: PlaybookSource
  /** Customized only: the shipped built-in changed after the copy was made. */
  builtinChanged?: boolean
  author: { kind: 'agent' | 'user'; agent: string | null } | null
  updatedAt: number | null
  /** Why it isn't a valid playbook (it still shows, so it can be fixed). */
  errors: string[]
}

export interface PlaybookStep {
  number: number
  title: string
  /** What the agent does. */
  agent: string
  /** What the user must do; the agent stops and asks. */
  user?: string
  notes?: string
  /** The mixer it acts on: the console, or Church Hub's virtual mixer. */
  mixer?: StepMixer
  /** The app state that shows it done. */
  check?: string
  /** Where in the app it is done (`service`, `settings/stage`…). */
  opens?: string
  /** A playbook going deeper into it. */
  playbook?: string
}

/** The two mixers a step can act on (CH-324's MixerRef kinds). */
export type StepMixer = 'console' | 'virtual'

/** get_playbook: the playbook with its steps, markdown and the prompt that starts it. */
export interface PlaybookDetail extends PlaybookSummary {
  steps: PlaybookStep[]
  markdown: string
  launchPrompt: string
}

export type PlaybookRunStatus =
  | 'running'
  | 'waiting-for-user'
  | 'done'
  | 'failed'
  | 'stopped'

/** Where one agent (or person) is in a playbook (app_playbook_inbox). */
export interface PlaybookRun {
  key: string
  /** The agent's name; null for a person. */
  agent: string | null
  playbookId: string
  playbookTitle: string
  step: number
  totalSteps: number
  stepTitle: string
  status: PlaybookRunStatus
  note?: string
  /** ISO time. */
  updatedAt: string
  /** The Church Hub session running it (its chat); null for an agent outside or a person. */
  sessionId: string | null
}

export interface PlaybookInbox {
  /** Newest first. */
  runs: PlaybookRun[]
}

/** One check as Church Hub reads it now (playbook_status). */
export interface PlaybookCheck {
  id: string
  ok: boolean
  /** What it saw, in English, for the agent. */
  detail: string
}

/**
 * Where a step stands for its day: Church Hub sees it done (verified),
 * someone marked it done or skipped, marked done but its check now fails
 * (recheck), or still to do.
 */
export type StepState = 'verified' | 'done' | 'skipped' | 'recheck' | 'todo'

export interface StepStatus {
  number: number
  title: string
  state: StepState
  mixer: StepMixer | null
  check: PlaybookCheck | null
  /** Who marked it (an agent's name; null for a person) and when (ms). */
  mark: { byAgent: string | null; at: number; note: string | null } | null
}

/** playbook_status for one playbook. */
export interface PlaybookStatus {
  id: string
  title: string
  cadence: 'once' | 'week' | 'day'
  day: string
  steps: StepStatus[]
  doneCount: number
  run: PlaybookRun | null
}

/** playbook_status for the whole Sunday. */
export interface SundayStatus {
  playbooks: PlaybookStatus[]
  /** Other playbooks someone runs now (a line check, a ring-out). */
  others: PlaybookStatus[]
  checks: PlaybookCheck[]
}

/** How a step shows: its state, or the one a run is on now. */
export type PlaybookStepState = StepState | 'current'
