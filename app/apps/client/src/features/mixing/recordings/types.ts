/** The client's view of the recordings tools (server: service/mixing/recordings/types.ts and routing/). */

import type { MixerFamily, PlanText } from '../types'

export type RecordingStatus = 'recording' | 'importing' | 'done' | 'interrupted'

export interface RecordingTrack {
  /** The USB channel it was recorded on, 1-based. */
  index: number
  input: string
  channels: number[]
  /** The channel it plays back into by default. */
  channel: number
  name: string
  file: string
}

export type NoteAuthor = 'user' | 'agent' | 'auto'

export interface RecordingNote {
  id: string
  recordingId: string
  text: string
  /** The track it is about; null: all tracks. */
  track: number | null
  /** Where in the recording (ms); null: the whole take. */
  atMs: number | null
  by: NoteAuthor
  agent: string | null
  pausedForMs: number | null
  /** The marker of Changes this is: its name, `text` its note ('' for none); else null. */
  marker: { id: number; name: string } | null
  createdAt: string
  editedAt: string | null
}

export interface Recording {
  id: string
  name: string
  status: RecordingStatus
  device: { consoleId: string | null; name: string; kind: string | null }
  sampleRate: number
  bitDepth: number
  durationMs: number
  audioInterface: string
  tracks: RecordingTrack[]
  missing: { inputs: number[]; labels: PlanText; why: PlanText } | null
  channelNames: Record<string, string>
  imported: {
    format: string
    from: string
    progress: number
    /** What one from AI Mixing lacks (a track's sound was gone). */
    missing?: PlanText[]
    /** Every track is silent, as AI Mixing recorded it. */
    silent?: boolean
  } | null
  /** A listen's take (AI Mixing's listen): the strip soloed and the loop it was heard through. */
  listen: ListenTake | null
  error: PlanText | null
  startedAt: string | null
  pausedAt: string | null
  createdAt: string
  notes: RecordingNote[]
  /** Audio frames lost because the computer fell behind: 0 when every frame was written. */
  droppedFrames: number
}

/** A recording's waveform as far as it is read (recording_waveform). */
export interface RecordingWaveform {
  /** Each track's peaks (0..1), by track number; none when its file is missing or damaged. */
  tracks: Record<number, number[]>
  reading: boolean
  error: string | null
}

export interface LoopRegion {
  startMs: number
  endMs: number
}

export interface PlaybackTrack {
  index: number
  channel: number
  mute: boolean
  solo: boolean
}

/** What plays through the console now (server: recordings/playback/types.ts). */
export interface PlaybackState {
  id: string
  recordingId: string | null
  title: string
  status: 'playing' | 'paused' | 'ended' | 'stopped'
  positionMs: number
  durationMs: number
  loop: LoopRegion | null
  tracks: PlaybackTrack[]
  notes: PlanText[]
}

/** Routing Church Hub changed and has yet to put back. */
export interface RoutingRestore {
  consoleId: string
  /** In English, for agents: `Recording "Sunday"`. */
  label: string
  /** Who changed it, said in the person's language. */
  holder: PlanText
  /** `listening`: a capture for the mix analysis that sets the routing for its seconds. */
  owner: 'playback' | 'recording' | 'listening'
  recordingId: string | null
  createdAt: string
  /** Left by an earlier run of Church Hub that stopped before putting it back. */
  fromEarlierRun: boolean
  /** Its owner runs now and puts it back itself when it ends. */
  running: boolean
}

export interface DiskSpace {
  freeBytes: number
  totalBytes: number
  secondsLeft?: number
}

export interface RecordingListResult {
  recordings: Recording[]
  playing: PlaybackState | null
  pendingRestores: RoutingRestore[]
  /** The import from AI Mixing under way. */
  aiMixingImport: AiMixingImport | null
  disk: DiskSpace
}

export interface AiMixingImport {
  recordings: number
  done: number
  bytes: number
  bytesDone: number
  /** Why it waits (a service is live, a recording runs); it goes on by itself. */
  waiting: PlanText | null
}

/** One of AI Mixing's recordings, as recording_import_ai_mixing_scan lists it. */
export interface AiMixingRecording {
  id: string
  name: string
  createdAt: string
  durationMs: number
  tracks: number
  notes: number
  bytes: number
  /** Only a new one can be brought: the rest are here, on their way, still recording, or have no sound. */
  state: 'new' | 'here' | 'importing' | 'running' | 'silent'
  missing: PlanText[]
  /** Why there is nothing to hear in it; null: there is. */
  noSound: PlanText | null
  interrupted: boolean
}

export interface AiMixingScan {
  recordings: AiMixingRecording[]
  freeBytes: number
  /** Why nothing can be imported now. */
  hold: PlanText | null
}

export interface RoutingChange {
  address: string
  value: string | number
  from?: string | number
  purpose: PlanText
}

export interface RecordingProposal {
  id: string
  title: string
  why: PlanText
  before: string
  after: string
  recommended: boolean
  decided?: 'approved' | 'declined'
  askAgain?: PlanText
}

export interface BeforeAfterRow {
  usb: number
  now: string
  after: string
  track: string | null
  /** The suggestion ids that change it. */
  changes: string[]
  changesContent: boolean
}

export interface RoutingApproval {
  id: string
  before: string
  after: string
  approvedAt: string
}

export interface RecordingPrefs {
  approved: RoutingApproval[]
  declined: string[]
  decidedAt: string
}

/** usb_routing_get, and recording_start's `needs_routing` answer. */
export interface UsbRoutingReport {
  mixerType: MixerFamily
  multitrackReady: boolean
  multitrackChanges: RoutingChange[]
  recording?: {
    tracks: { usb: number; name: string }[]
    proposals: RecordingProposal[]
    missing?: { labels: PlanText; why: PlanText }
    notes: PlanText[]
    carried: number
    audioInterface?: string
    prefs: RecordingPrefs | null
    table: BeforeAfterRow[]
  }
}

/** The sound card the connected console's next recording uses (recording_settings). */
export interface RecordingCard {
  id: string
  name: string
  channels: number
  /** null: the card's own rate, known once it opens. */
  sampleRate: number | null
  /** Chosen in Settings, rather than found (the console's USB interface). */
  saved: boolean
  /** Why it carries fewer channels than the console sends. */
  why?: PlanText
}

/**
 * recording_settings: the routing report and the sound card while a console
 * is connected (the card null, with why, when none is found), and the backups
 * choice always.
 */
export type RecordingSettings = Partial<UsbRoutingReport> & {
  audioInBackups: boolean
  audioDevice?: RecordingCard | null
  audioDeviceProblem?: PlanText
}

export interface AudioDevice {
  id: string
  name: string
  inputs: number
  outputs: number
  mixer: boolean
}

/** A recording's input levels and time, or a playback's position (`mixing_recording_live`). */
export type RecordingLiveFrame =
  | {
      kind: 'recording'
      id: string
      levels: number[]
      positionMs: number
      paused: boolean
      droppedFrames: number
    }
  | {
      kind: 'playback'
      recordingId: string | null
      positionMs: number
      paused: boolean
      /** It played to its end: the next Play starts over. */
      ended?: true
    }

export interface BrowseEntry {
  name: string
  path: string
  kind: 'folder' | 'session' | 'audio' | 'unsupported'
  detail?: PlanText
  size?: number
}

export interface BrowseResult {
  path: string
  parent: string | null
  entries: BrowseEntry[]
  audioFiles: number
  /** AI Mixing's recordings in this folder. */
  aiMixingRecordings: number
  places: { name: string; path: string }[]
}

export interface ImportTrackPlan {
  key: string
  name: string
  channel: number | null
  reason: PlanText
  include: boolean
  input?: string
}

export interface ImportTake {
  id: string
  label: string
  durationMs: number
}

export interface ImportPlan {
  format: 'waveform' | 'reaper' | 'ableton' | 'stems' | 'multichannel'
  name: string
  path: string
  durationMs: number
  sampleRate: number
  tracks: ImportTrackPlan[]
  missing: { ref: string; tracks: string[] }[]
  warnings: PlanText[]
  mediaFolders: string[]
  channels: number
  channelNames: Record<string, string>
  takes?: ImportTake[]
  take?: string
  mappingNotes?: PlanText[]
}

/** A track's playback choice in the player. */
export interface LaneSettings {
  channel: number
  mute: boolean
  solo: boolean
}

/** What a listen recorded: kept so a later listen can be compared with it. */
export interface ListenTake {
  /** The solo switch's strip: kind "channel", "bus", "main"…, its number, the console's label "Ch 5". */
  target: {
    kind: string
    number: number | null
    label: string
    soloSwitch: number
  }
  soloSettings: string
  loop: { channels: number[]; usbSends: number[]; offsetDb?: number }
  /** False when it has Church Hub's own name, which the app says in the person's language. */
  named: boolean
}

/** A console value align_tracks plans, with what it is for. */
export interface AlignChange {
  target: { kind: 'channel'; number: number }
  param: string
  value: boolean | number
  purpose: PlanText
}

/** Two tracks of one source lined up (align_tracks). */
export interface AlignResult {
  a: { track: number; name: string }
  b: { track: number; name: string }
  /** How much later B arrives than A, ms (negative: B is earlier). */
  delayMs: number
  inverted: boolean
  /** How alike they are once lined up, 0..1. */
  correlation: number
  plan: { changes: AlignChange[]; manual: PlanText[] }
  applied?: { groupId: string }
}
