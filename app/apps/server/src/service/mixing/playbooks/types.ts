import type { PlaybookCheckId } from './checks/checkIds'
import type { StepPlace } from './stepPlaces'

/**
 * Playbooks: Markdown procedures an agent follows step by step (line check,
 * ring-out, vocal blend), asking the user in its own chat whenever they must
 * act. The built-in ones ship with Church Hub; a person's or an agent's own
 * and their edits of a built-in ("customized") live in `mixing_playbooks`.
 */

export interface PlaybookStep {
  number: number
  title: string
  /** What the agent does in this step. */
  agent: string
  /** What the user must do; the agent stops and asks before going on. */
  user?: string
  /** Text of the step outside the Agent and User parts. */
  notes?: string
  /** Which mixer the step acts on (`**Mixer:**`): the console, or Church Hub's virtual mixer. */
  mixer?: StepMixer
  /** The state that shows the step done (`**Check:**`), one of PLAYBOOK_CHECK_IDS. */
  check?: PlaybookCheckId
  /** Where in the app the step is done (`**Opens:**`), one of STEP_PLACES. */
  opens?: StepPlace
  /** A playbook that goes deeper into the step (`**Playbook:**`). */
  playbook?: string
}

export type PlaybookCadence = 'once' | 'week' | 'day'

/** The two mixers a step can act on (CH-324's MixerRef kinds). */
export type StepMixer = 'console' | 'virtual'

export interface Playbook {
  name: string
  title: string
  description: string
  equipment: string[]
  estimatedTime?: string
  /** How long its marks last (`cadence:`): set up once, done each week, or each day (the default). */
  cadence?: PlaybookCadence
  /** Markdown before the steps: purpose and rules for the whole run. */
  intro: string
  steps: PlaybookStep[]
  /** Markdown after the steps (e.g. "## When something goes wrong"). */
  outro: string
}

export interface ParsedPlaybook {
  playbook: Playbook
  /** Why the markdown isn't a valid playbook; empty when it is. */
  errors: string[]
}

/** Changes to one step; `user: null` removes the user's part. */
export interface StepPatch {
  number: number
  title?: string
  agent?: string
  user?: string | null
  notes?: string | null
  /** Insert a new step at `number`, shifting the rest down. */
  insert?: boolean
  /** Remove step `number`. */
  remove?: boolean
}

export type PlaybookSource = 'built-in' | 'user' | 'customized'

/** Who wrote a playbook: a person, or an agent by its display name. */
export interface PlaybookAuthor {
  kind: 'agent' | 'user'
  agent: string | null
}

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
  /** Who last wrote the user's or customized copy; null for a built-in. */
  author: PlaybookAuthor | null
  /** When the copy was last written (ms); null for a built-in. */
  updatedAt: number | null
  /** Why it isn't a valid playbook (it still shows, so it can be fixed). */
  errors: string[]
}

export interface PlaybookDetail extends PlaybookSummary {
  markdown: string
  playbook: Playbook
}

/** A user's or customized playbook as stored. */
export interface StoredPlaybook {
  id: string
  markdown: string
  /** Customized copy: the hash of the built-in it started from (or was kept against). */
  builtinBase: string | null
  author: PlaybookAuthor
  createdAt: number
  updatedAt: number
}

export type RunStatus =
  | 'running'
  | 'waiting-for-user'
  | 'done'
  | 'failed'
  | 'stopped'

/** Where one caller is in a playbook: one run per agent (by name) or person. */
export interface RunProgress {
  /** The agent's name, or `user:<id>` for a person. */
  key: string
  /** The agent's display name; null for a person. */
  agent: string | null
  playbookId: string
  playbookTitle: string
  step: number
  totalSteps: number
  stepTitle: string
  status: RunStatus
  note?: string
  /** ISO time. */
  updatedAt: string
  /** The Church Hub session reporting it; null for an agent outside Church Hub or a person. */
  sessionId: string | null
}

/** What playbook_progress reports: a run's status, or one step finished or skipped. */
export type ProgressStatus = RunStatus | 'step-done' | 'skipped'
