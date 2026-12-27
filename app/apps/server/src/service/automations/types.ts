import type { MixerRef, MixerTag } from '../mixing/mixers/types'
import type { MixParamValue, MixValue } from '../mixing/types'

/** The Automations page's groups, in its order. */
export const AUTOMATION_TYPES = [
  'mixer',
  'scenes',
  'presentations',
  'screens',
  'background',
] as const

export type AutomationType = (typeof AUTOMATION_TYPES)[number]

/**
 * When a mixer automation applies: `always` (the normal mix, whenever nothing
 * else sets a value), while one of its OBS scenes is on air, or while one of
 * its songs is on screen.
 */
export type MixerTrigger =
  | { kind: 'always' }
  | { kind: 'scene'; scenes: string[] }
  | { kind: 'song'; songIds: number[] }

/** What happens to its values once its scene or song ends: put back as they were, or left. */
export type AtEnd = 'restore' | 'leave'

export interface MixerAutomationInput {
  trigger: MixerTrigger
  /** Null: whichever console is connected (what Slujbă's mixes did). */
  mixer: MixerRef | null
  values: MixValue[]
  atEnd: AtEnd
  enabled: boolean
}

export interface MixerAutomation extends MixerAutomationInput {
  id: number
  updatedAt: number
}

/** What made automations do something: a scene, a song, a switch by hand. */
export type RunCause =
  | { kind: 'scene'; scene: string }
  | { kind: 'song'; title: string }
  | { kind: 'songEnded' }
  | { kind: 'content'; content: string }
  | { kind: 'streamStarted' | 'streamStopped' }
  | { kind: 'recordingStarted' | 'recordingStopped' }
  | { kind: 'appStarted' }
  | { kind: 'time' }
  | { kind: 'mixerConnected' }
  | { kind: 'edited' }

/** One value an automation changed, as the history shows it. */
export interface RunChange extends Omit<MixValue, 'value'> {
  before: MixParamValue | null
  after: MixParamValue | null
}

/** What a run did: a mixer's changes, or the one thing the others do. */
export type RunResult =
  | {
      kind: 'mixer'
      mixer: MixerTag
      changes: RunChange[]
      /** Moved by hand since the automation set them, so not put back. */
      leftAlone: Omit<MixValue, 'value'>[]
      /** The mixer didn't take them. */
      missed: number
    }
  | { kind: 'sceneSwitched'; scene: string }
  | { kind: 'presentationStarted' | 'presentationStopped'; title: string }
  | { kind: 'done' }
  | { kind: 'failed'; error: string }

export interface AutomationRun {
  id: number
  type: AutomationType
  /** The automations behind it, by key (`mixer:12`). */
  automations: string[]
  cause: RunCause
  result: RunResult
  /** The mixer's change group an undo takes back; null when there is nothing to undo. */
  changeGroup: string | null
  /** Unix ms. */
  at: number
}

/** Something that keeps an automation from doing what it says, or that makes two of them disagree. */
export type AutomationProblem =
  | { kind: 'clash'; with: string[]; values: Omit<MixValue, 'value'>[] }
  | { kind: 'lostScene'; scene: string }
  | { kind: 'lostSong'; songId: number }
  | { kind: 'lostMixer' }
  /** The same kind of content is set to switch to these scenes too: only the first one is used. */
  | { kind: 'otherScenes'; scenes: string[] }
