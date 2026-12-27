import type { MixerTag } from '../../mixing/mixers/types'
import type { AutomationTrigger, StartOnDays } from '../../schedules/types'
import type { Permission } from '../../users'
import type {
  AutomationProblem,
  AutomationType,
  MixerAutomation,
} from '../types'

/** What an automation does, for the sentence the page says it in. */
export type AutomationWhat =
  | {
      kind: 'mixer'
      automation: MixerAutomation
      /** Its mixer by name; null: whichever console is connected. */
      mixer: MixerTag | null
      /** The songs it waits for, by name (null: deleted). */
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
      trigger: AutomationTrigger
    }
  | { kind: 'presentationAppStart'; scheduleId: number; title: string }
  | {
      kind: 'presentationDays'
      scheduleId: number
      title: string
      startOn: StartOnDays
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

export interface AutomationDraft {
  key: string
  what: AutomationWhat
  enabled: boolean
  problems: AutomationProblem[]
}

/** One kind of automation: where it is kept, who sees it and who may change it. */
export interface AutomationProvider {
  /** Its keys are `<kind>` or `<kind>:<id>`. */
  kind: string
  type: AutomationType
  /** Any one of these shows it. */
  view: Permission[]
  change: Permission
  /** Seen and changed only on this computer itself, as its settings are (backups, the sync). */
  onlyHere?: true
  /**
   * Pausing its group doesn't stop it: something else does it (YouTube), a
   * service depends on it (the stream's upload, the sync), or it answers what
   * a person just pressed (a verse chosen, the music stopped).
   */
  keepsRunning?: true
  list(): AutomationDraft[] | Promise<AutomationDraft[]>
  /**
   * Whether a key not listed yet is one it could have: switched off before it
   * is set up, an automation saved as off never runs in between.
   */
  mayComeLater?(key: string): boolean
  setEnabled(key: string, enabled: boolean): void | Promise<void>
}

/** An automation as the page shows it. */
export interface AutomationItem extends AutomationDraft {
  type: AutomationType
  canChange: boolean
  /** Its group is paused, and it with it. */
  paused: boolean
  /** When it last did something (Unix ms); null when it hasn't yet. */
  lastRunAt: number | null
}
