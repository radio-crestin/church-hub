import type {
  MixerTag,
  MixParamValue,
  MixTarget,
  MixValue,
} from '~/features/mixing/types'

/** The page's groups, in its order. */
export type AutomationType =
  | 'mixer'
  | 'scenes'
  | 'presentations'
  | 'screens'
  | 'background'

/** The console an automation is for; null: whichever is connected. */
export type MixerRef = Pick<MixerTag, 'kind' | 'id'>

export type MixerTrigger =
  | { kind: 'always' }
  | { kind: 'scene'; scenes: string[] }
  | { kind: 'song'; songIds: number[] }

/** What its values do once its scene or song ends: go back, or stay. */
export type AtEnd = 'restore' | 'leave'

/** What a person sets for a mixer automation, besides its switch. */
export interface MixerDraft {
  trigger: MixerTrigger
  mixer: MixerRef | null
  values: MixValue[]
  atEnd: AtEnd
}

export interface MixerAutomation extends MixerDraft {
  id: number
  enabled: boolean
  updatedAt: number
}

export type TriggerEvent =
  | 'scene_selected'
  | 'stream_started'
  | 'stream_stopped'
  | 'recording_started'
  | 'recording_stopped'

/** What an automation does, by kind, with the names its sentence needs. */
export type AutomationWhat =
  | {
      kind: 'mixer'
      automation: MixerAutomation
      mixer: MixerTag | null
      songs: { id: number; title: string | null }[]
    }
  | { kind: 'contentScene'; content: string; scene: string }
  | { kind: 'streamStartScene' | 'streamStopScene'; scene: string }
  | { kind: 'youtubeStart' | 'youtubeStop' }
  /** Written in the YouTube description during a livestream; neither: nothing is chosen. */
  | { kind: 'youtubeText'; verses: boolean; songs: boolean }
  | { kind: 'streamUpload' }
  | {
      kind: 'presentationStart' | 'presentationStop'
      scheduleId: number
      title: string
      trigger: { event: TriggerEvent; sceneName: string | null }
    }
  | { kind: 'presentationAppStart'; scheduleId: number; title: string }
  | {
      kind: 'presentationDays'
      scheduleId: number
      title: string
      startOn: { days: number[]; from: string }
    }
  | {
      kind: 'presentationAutoplay'
      scheduleId: number
      title: string
      seconds: number
      loop: boolean
    }
  | { kind: 'countdown' }
  | { kind: 'screenOpen'; screenId: number; name: string }
  | { kind: 'biblePresent' }
  | { kind: 'musicFade'; seconds: number }
  | { kind: 'musicZeroAfterStop' | 'musicStartAtZero' }
  | { kind: 'songUpdates' }
  | { kind: 'driveBackup' | 'cloudBackup'; everyHours: number }
  | { kind: 'sync' }
  | { kind: 'webhook'; name: string; events: string[] }
  /** This computer opens Church Hub when it starts: kept by the desktop app, not the server. */
  | { kind: 'appAutostart' }

/** A mixer setting, without its value. */
export type SettingRef = Pick<MixValue, 'target' | 'param' | 'setting'>

export type AutomationProblem =
  | { kind: 'clash'; with: string[]; values: SettingRef[] }
  | { kind: 'lostScene'; scene: string }
  | { kind: 'lostSong'; songId: number }
  | { kind: 'lostMixer' }
  | { kind: 'otherScenes'; scenes: string[] }

export interface AutomationItem {
  key: string
  type: AutomationType
  what: AutomationWhat
  enabled: boolean
  /** Its group is paused, and it with it. */
  paused: boolean
  canChange: boolean
  problems: AutomationProblem[]
  /** When it last did something (Unix ms); null when it hasn't yet. */
  lastRunAt: number | null
}

export interface AutomationsState {
  items: AutomationItem[]
  paused: AutomationType[]
  /** The groups this person may pause. */
  canPause: AutomationType[]
  /** The mixer automation being tried now. */
  trying: { mixer: MixerRef; endsInMs: number } | null
}

/** What is held back on this computer: the groups paused, and the keys of the automations off. */
export interface AutomationsGate {
  paused: AutomationType[]
  off: string[]
}

export interface SettingChange {
  target: MixTarget
  param: string
  before: MixParamValue | null
  after: MixParamValue | null
}

export type RunCause =
  | { kind: 'scene'; scene: string }
  | { kind: 'song'; title: string }
  | { kind: 'content'; content: string }
  | {
      kind:
        | 'songEnded'
        | 'streamStarted'
        | 'streamStopped'
        | 'recordingStarted'
        | 'recordingStopped'
        | 'appStarted'
        | 'time'
        | 'mixerConnected'
        | 'edited'
    }

export type RunResult =
  | {
      kind: 'mixer'
      mixer: MixerTag
      changes: SettingChange[]
      leftAlone: SettingRef[]
      missed: number
    }
  | { kind: 'sceneSwitched'; scene: string }
  | { kind: 'presentationStarted' | 'presentationStopped'; title: string }
  | { kind: 'done' }
  | { kind: 'failed'; error: string }

export interface AutomationRun {
  id: number
  type: AutomationType
  automations: string[]
  cause: RunCause
  result: RunResult
  changeGroup: string | null
  /** All it changed was taken back since. */
  undone: boolean
  /** Unix ms. */
  at: number
}

export interface RunsPage {
  runs: AutomationRun[]
  next: number | null
}

export interface MixPreview {
  mixer: MixerTag
  /** Each value the mixer has, from what it is now to what it would be. */
  values: (SettingChange & { changes: boolean })[]
}

export type MixTry = MixPreview & { endsInMs: number }
