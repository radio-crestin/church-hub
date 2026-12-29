import type { NamedSetting } from '../console/namedSetting'
import type { MixerRef, MixerTag } from '../mixers/types'
import type { MixParamValue, MixValue } from '../types'

/**
 * Who writes through applyTracked: a person in Church Hub (`operator`), the
 * mixer's automations (`automation`), an undo, or the assistant (`ai`).
 */
export type TrackedSource = 'operator' | 'automation' | 'undo' | 'ai'

/** Who made a logged change: a tracked writer, or someone on the console itself or in another app (`console`). */
export type ChangeSource = TrackedSource | 'console'

/**
 * Why a change was not written: it would mute or pull down the main or the preacher's channel (`protected`),
 * it moves a level too far at once (`step_too_large`), automation wrote it
 * too often (`rate_limited`), or it would feed the console's solo loop back
 * round or leave Listen deaf (`solo_loop`, whoever wrote it, unless confirmed).
 */
export type SkipReason =
  | 'protected'
  | 'step_too_large'
  | 'rate_limited'
  | 'solo_loop'

export interface TrackedApply {
  changes: MixValue[]
  source: TrackedSource
  /** What it was for, as the Changes list shows it: a song's or a scene's name, an AI request. */
  reason: string | null
  /** Changes sharing a group are undone together (what the automations set at one moment is one group); made when omitted. */
  groupId?: string
  /** The person who asked, for `operator`, `undo` and an applied `ai` proposal. */
  userId?: number | null
  /** The agent that wrote it over MCP ("Claude Code", "Codex"), for `ai` and an agent's `undo`. */
  agent?: string | null
  /** The Church Hub session (terminal tab) the agent runs in, for the change log's session filter. */
  sessionId?: string | null
  /**
   * The automations a person made for the mixer: their intent, so the
   * protected-strip and step checks don't apply; they still apply to the
   * assistant and to heuristic automation.
   * The rate limit still does.
   */
  userRule?: boolean
  /**
   * A person applied the agent's proposal: their decision, so the agent's
   * pace (the rate limit) doesn't hold it back. Protected strips and
   * the step limit still apply.
   */
  approved?: boolean
  /**
   * A listen's routing (what the computer gets, which nobody hears): neither held to the agent's pace nor counted
   * in it, so an agent can listen, change something and listen again.
   */
  unpaced?: boolean
  /**
   * One drag of a control (a fader, a knob): each of its writes rewrites the
   * same logged change, so the drag is one change and one undo. `end` when it
   * was released; one left idle 1.5 s ends by itself.
   */
  gesture?: { id: string; end: boolean }
  /** The person said the solo loop may change: what would break it is written all the same (and said). */
  confirmSoloLoop?: boolean
  /** The mixer it is for (list_mixers): the chosen console when omitted; another console or the virtual mixer is refused. */
  mixer?: MixerRef
}

/** What a change set does to the console's solo loop, in words: what was refused, what is worth saying. */
export interface SoloLoopNotes {
  refused: string[]
  warnings: string[]
  /** The refused ones were written because the call confirmed it. */
  confirmed: boolean
}

/** One logged change. `before` is null when the console's value wasn't known; `after` is null unless it was applied. */
export interface MixChange {
  id: number
  groupId: string
  source: ChangeSource
  reason: string | null
  change: MixValue
  before: MixParamValue | null
  after: MixParamValue | null
  /** A numbered setting (`dyn/par/02`) as the model a WING's block held then names it. */
  setting?: NamedSetting
  status: 'applied' | 'skipped'
  skipReason: SkipReason | null
  /** The change this one undid. */
  undoOf: number | null
  /** The undo that undid this change since, if one did. */
  undoneBy: number | null
  /** The effect type change whose new effect reset this setting (its old effect's value → the new one's): shown with it, undone with it. */
  resetOf: number | null
  /** Undoing it needs `mixing.setup` (writesSetup). Only in the lists of changes, and only when it does. */
  needsSetup?: true
  /** The person who made it in Church Hub; null for automation and the console. */
  user: { id: number; name: string | null } | null
  /** The agent that made it over MCP ("Claude Code"); null for people, automation and the console. */
  agent: string | null
  /** The Church Hub session (its terminal tab) the agent ran in; null outside one. */
  sessionId: string | null
  /** The mixer it went to: the console (by its saved id) or the virtual mixer; null when no console was chosen. */
  mixer: MixerTag | null
  /** Unix time in ms. */
  at: number
}

export interface TrackedResult {
  groupId: string
  /** The mixer it went to: the chosen console. */
  mixer: MixerTag | null
  applied: MixChange[]
  skipped: MixChange[]
  /** The value the console didn't take; the ones after it were not written. */
  failed: { change: MixValue; error: string } | null
  /** Only when the changes touched the solo loop. */
  soloLoop?: SoloLoopNotes
}
