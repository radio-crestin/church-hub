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
}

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
}

export interface PlaybookInbox {
  /** Newest first. */
  runs: PlaybookRun[]
}

/** How a step stands in a run. */
export type PlaybookStepState = 'done' | 'current' | 'todo'
