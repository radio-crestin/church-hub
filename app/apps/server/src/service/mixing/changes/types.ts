import type { MixerRef, MixerTag } from '../mixers/types'
import type { MixParam, MixParamValue, MixTarget, MixValue } from '../types'

/**
 * Who writes through applyTracked: a person in Church Hub (`operator`), the
 * default mix and its overrides (`automation`), an undo, or the assistant (`ai`).
 */
export type TrackedSource = 'operator' | 'automation' | 'undo' | 'ai'

/** Who made a logged change: a tracked writer, or someone on the console itself or in another app (`console`). */
export type ChangeSource = TrackedSource | 'console'

/**
 * Why a change was not written: the operator holds the parameter (`locked`),
 * it would mute or pull down the main or the preacher's channel (`protected`),
 * it moves a level too far at once (`step_too_large`), automation wrote it
 * too often (`rate_limited`), or it would feed the console's solo loop back
 * round or leave Listen deaf (`solo_loop`, whoever wrote it, unless confirmed).
 */
export type SkipReason =
  | 'locked'
  | 'protected'
  | 'step_too_large'
  | 'rate_limited'
  | 'solo_loop'

export interface TrackedApply {
  changes: MixValue[]
  source: TrackedSource
  /** What it was for, as the Changes list shows it: a song's or a scene's name, an AI request. */
  reason: string | null
  /** Changes sharing a group are undone together (one override switch is one group); made when omitted. */
  groupId?: string
  /** The person who asked, for `operator`, `undo` and an applied `ai` proposal. */
  userId?: number | null
  /** The agent that wrote it over MCP ("Claude Code", "Codex"), for `ai` and an agent's `undo`. */
  agent?: string | null
  /** The Church Hub session (terminal tab) the agent runs in, for the change log's session filter. */
  sessionId?: string | null
  /**
   * The user's saved settings (the default mix, scene and song overrides,
   * the mute rules moved from the livestream mixer): their intent, so the
   * protected-strip and step checks don't apply; they still apply to the
   * assistant and to heuristic automation.
   * Locks and the rate limit still do.
   */
  userRule?: boolean
  /**
   * A person applied the agent's proposal: their decision, so the agent's
   * pace (the rate limit) doesn't hold it back. Locks, protected strips and
   * the step limit still apply.
   */
  approved?: boolean
  /**
   * One drag of a control (a fader, a knob): each of its writes rewrites the
   * same logged change, so the drag is one change and one undo. `end` when it
   * was released; one left idle 1.5 s ends by itself.
   */
  gesture?: { id: string; end: boolean }
  /** The person said the solo loop may change: what would break it is written all the same (and said). */
  confirmSoloLoop?: boolean
  /**
   * false: an operator's write that doesn't lock what it wrote from
   * automation (a whole-console setup and its undo lay the console out; they
   * aren't a move to hold).
   */
  lock?: false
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
  status: 'applied' | 'skipped'
  skipReason: SkipReason | null
  /** The change this one undid. */
  undoOf: number | null
  /** The undo that undid this change since, if one did. */
  undoneBy: number | null
  /** The effect type change whose new effect reset this setting (its old effect's value → the new one's): shown with it, undone with it. */
  resetOf: number | null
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

/** A parameter the operator moved: automation and the assistant leave it alone until it is resumed. */
export interface MixLock {
  /** `channel:3:level`, `send:1:5:on`, `main:on` (mixValueKey). */
  key: string
  target: MixTarget
  param: MixParam
  /** Unix time in ms. */
  since: number
}
