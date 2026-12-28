import type { PlanText } from '../planText/planText'
import type { MissingInputs } from '../routing/recording/types'
import type { RoutingChange, RoutingSnapshot } from '../routing/types'

export type RecordingStatus = 'recording' | 'importing' | 'done' | 'interrupted'

/** The mic or source on stage that feeds a track's channel. */
export interface TrackLink {
  kind: 'mic' | 'source'
  name: string
  detail?: string
}

/** What a listen recorded (the listen tool): kept so a later listen can be compared with it. */
export interface ListenTake {
  /** The strip soloed: its solo switch's kind ("channel", "bus", "main") and number, label "Ch 5", the switch. */
  target: {
    kind: string
    number: number | null
    label: string
    soloSwitch: number
  }
  /** The solo settings, in words: "PFL", "AFL", "the console's setting". */
  soloSettings: string
  /** The loop: the console channels the phones come back on, the USB sends carrying them, its level offset. */
  loop: { channels: number[]; usbSends: number[]; offsetDb?: number }
  /** False when it has Church Hub's own name ("Listen: Ch 5"), which the app says in the person's language. */
  named: boolean
}

export interface RecordingTrack {
  /** The USB channel, 1-based: track N is USB channel N (an import numbers its tracks the same way). */
  index: number
  /** What it recorded: "In 14" (X Air: the socket), "Ch 3", "Aux in L". */
  input: string
  /** The channels whose signal it is, as the patch was when recorded. */
  channels: number[]
  /** The channel it plays back into by default. */
  channel: number
  /** Its channel's name when recorded, else the input. */
  name: string
  /** Relative to the recording's folder; absolute for an imported file used where it is. */
  file: string
  link?: TrackLink
}

/** The console a recording was made on (or imported for). */
export interface RecordingDevice {
  /** The saved console's id, when there is one. */
  consoleId: string | null
  name: string
  /** 'x32' | 'xair' | 'practice', or null for an import with no console. */
  kind: string | null
  model?: string
}

export type NoteAuthor = 'user' | 'agent' | 'auto'

export interface RecordingNote {
  id: string
  recordingId: string
  text: string
  /** The track it is about; null: all tracks. */
  track: number | null
  /** Where in the recording (ms, pauses left out); null: the whole take. */
  atMs: number | null
  by: NoteAuthor
  agent: string | null
  /** On a pause's note: how long it was paused there (set on resume). */
  pausedForMs: number | null
  /** The marker of Changes this is (put there while it recorded): its name, `text` its note ('' for none). Else null. */
  marker: { id: number; name: string } | null
  createdAt: string
  editedAt: string | null
}

export interface ImportedFrom {
  format: string
  /** The session file or folder. */
  from: string
  /** Tracks that play the session's own files where they are. */
  inPlace: number
  copied: boolean
  /** 0..1 while importing. */
  progress: number
  /** What one from AI Mixing lacks (a track's sound was gone), said in the person's language. */
  missing?: PlanText[]
  /** One from AI Mixing: whether every track is silent. Undefined until it was looked at (repairImports). */
  silent?: boolean
}

export interface Recording {
  id: string
  name: string
  status: RecordingStatus
  device: RecordingDevice
  room: { id: string; name: string } | null
  sampleRate: number
  bitDepth: number
  /** Length so far while recording (pauses left out), else its length. */
  durationMs: number
  /** The computer's sound card it came from, by name, and its id (osc_list_audio_devices). */
  audioInterface: string
  audioDeviceId: string | null
  tracks: RecordingTrack[]
  /** Inputs the sound card couldn't record, and why. */
  missing: MissingInputs | null
  /** The USB routing before recording, and what was changed for it. */
  routing: { before: RoutingSnapshot | null; changed: RoutingChange[] }
  /** Channel number → name on the console when recording started. */
  channelNames: Record<string, string>
  imported: ImportedFrom | null
  /** A listen's take (the listen tool): the strip it soloed and the loop it heard it through. */
  listen: ListenTake | null
  /** Why it was interrupted, said by the app in the person's language. */
  error: PlanText | null
  /** When audio started coming in; null while the sound card opens. */
  startedAt: string | null
  pausedAt: string | null
  /** Time spent paused before the current stretch. */
  pausedMs: number
  /** Audio frames lost while recording (the computer fell behind, so the tracks skip there): 0 for a clean take. */
  droppedFrames: number
  createdAt: string
  updatedAt: string
  notes: RecordingNote[]
}
