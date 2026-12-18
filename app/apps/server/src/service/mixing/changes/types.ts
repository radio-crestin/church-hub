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
 * it moves a level too far at once (`step_too_large`), or automation wrote it
 * too often (`rate_limited`).
 */
export type SkipReason =
  | 'locked'
  | 'protected'
  | 'step_too_large'
  | 'rate_limited'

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
  /**
   * The user's saved settings (the default mix, scene and song overrides,
   * the mute rules moved from the livestream mixer): their intent, so the
   * protected-strip and step checks don't apply; they still apply to the
   * assistant and to heuristic automation.
   * Locks and the rate limit still do.
   */
  userRule?: boolean
  /**
   * One drag of a control (a fader, a knob): each of its writes rewrites the
   * same logged change, so the drag is one change and one undo. `end` when it
   * was released; one left idle 1.5 s ends by itself.
   */
  gesture?: { id: string; end: boolean }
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
  /** The person who made it in Church Hub; null for automation and the console. */
  user: { id: number; name: string | null } | null
  /** The agent that made it over MCP ("Claude Code"); null for people, automation and the console. */
  agent: string | null
  /** Unix time in ms. */
  at: number
}

export interface TrackedResult {
  groupId: string
  applied: MixChange[]
  skipped: MixChange[]
  /** The value the console didn't take; the ones after it were not written. */
  failed: { change: MixValue; error: string } | null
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
