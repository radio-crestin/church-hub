/** The client's view of the recordings tools (server: service/mixing/recordings/types.ts and routing/). */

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
  missing: { inputs: number[]; labels: string; why: string } | null
  channelNames: Record<string, string>
  imported: { format: string; from: string; progress: number } | null
  error: string | null
  startedAt: string | null
  pausedAt: string | null
  createdAt: string
  notes: RecordingNote[]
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
  notes: string[]
}

/** Routing Church Hub changed and has yet to put back. */
export interface RoutingRestore {
  consoleId: string
  label: string
  owner: 'playback' | 'recording'
  recordingId: string | null
  createdAt: string
  /** Left by an earlier run of Church Hub that stopped before putting it back. */
  fromEarlierRun: boolean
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
  disk: DiskSpace
}

export interface RoutingChange {
  address: string
  value: string | number
  from?: string | number
  purpose: string
}

export interface RecordingProposal {
  id: string
  title: string
  why: string
  before: string
  after: string
  recommended: boolean
  decided?: 'approved' | 'declined'
  askAgain?: string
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
  mixerType: 'x32' | 'xair'
  multitrackReady: boolean
  multitrackChanges: RoutingChange[]
  recording?: {
    tracks: { usb: number; name: string }[]
    proposals: RecordingProposal[]
    missing?: { labels: string; why: string }
    notes: string[]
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
  why?: string
}

/**
 * recording_settings: the routing report and the sound card while a console
 * is connected (the card null, with why, when none is found), and the backups
 * choice always.
 */
export type RecordingSettings = Partial<UsbRoutingReport> & {
  audioInBackups: boolean
  audioDevice?: RecordingCard | null
  audioDeviceProblem?: string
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
    }
  | {
      kind: 'playback'
      recordingId: string | null
      positionMs: number
      paused: boolean
    }

export interface BrowseEntry {
  name: string
  path: string
  kind: 'folder' | 'session' | 'audio' | 'unsupported'
  detail?: string
  size?: number
}

export interface BrowseResult {
  path: string
  parent: string | null
  entries: BrowseEntry[]
  audioFiles: number
  places: { name: string; path: string }[]
}

export interface ImportTrackPlan {
  key: string
  name: string
  channel: number | null
  reason: string
  include: boolean
  input?: string
}

export interface ImportTake {
  id: string
  label: string
  durationMs: number
}

export interface ImportPlan {
  formatName: string
  name: string
  path: string
  durationMs: number
  sampleRate: number
  tracks: ImportTrackPlan[]
  missing: { ref: string; tracks: string[] }[]
  warnings: string[]
  mediaFolders: string[]
  channels: number
  channelNames: Record<string, string>
  takes?: ImportTake[]
  take?: string
  mappingNotes?: string[]
}

/** A track's playback choice in the player. */
export interface LaneSettings {
  channel: number
  mute: boolean
  solo: boolean
}
