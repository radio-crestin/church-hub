import type { PlanText } from '../../planText/planText'
import type { RoutingKind, RoutingSnapshot } from '../../routing/types'
import type { RecordingDevice } from '../types'

// ---------- a session as the importers read it ----------

export type SessionFormat =
  | 'waveform'
  | 'reaper'
  | 'ableton'
  | 'stems'
  | 'multichannel'

/** One stretch of an audio file, placed on the session's timeline (seconds). */
export interface SessionClip {
  /** The audio file as the session names it: shown when it can't be found. */
  ref: string
  /** Where to look for it, in order (absolute paths). */
  candidates: string[]
  /** Found: the file to read. */
  file?: string
  /** Where it starts on the session's timeline, seconds. */
  start: number
  /** How long it plays, seconds. */
  length: number
  /** Where in the file it starts, seconds. */
  offset: number
  /** File seconds per timeline second: 1 unless the DAW speeds the clip up or down. */
  rate: number
  gainDb: number
  muted: boolean
  fadeIn: number
  fadeOut: number
  /** Only these channels of the file (0 = left), when the DAW picks some. */
  channels?: number[]
  /** The take it belongs to (SessionTake.id), when the session holds several. */
  take?: string
}

export interface SessionTrack {
  name: string
  muted: boolean
  clips: SessionClip[]
  /** A multichannel file's channel: this track is that one channel of every clip. */
  sourceChannel?: number
  /** The audio input it was recorded from, as the DAW names it ("In 5", "In 1 + In 2"), and the numbers in it. */
  input?: { name: string; numbers: number[] }
}

/**
 * One recording pass of an archive edit (a weekly service): the clips of every track recorded together. Found by
 * the take number in the file names, else by the gaps on the timeline; in a folder of stems, by the take or date
 * in the names.
 */
export interface SessionTake {
  /** "3" (the take number), "at-1234" (a group found by the gaps: its start, seconds), "2026-10-18_1530" (stems by date). */
  id: string
  number?: number
  /** "2026-10-18 15:30": a take named by the date in its files' names. */
  label?: string
  /** When it was recorded (ISO), when the names say: else its files' time. */
  date?: string
  /** On the timeline, seconds. */
  start: number
  end: number
  /** False: files on disk that look like a take of this edit but that no clip plays. */
  inEdit: boolean
  /** A take not in the edit: its files. */
  files?: string[]
}

export interface ParsedSession {
  format: SessionFormat
  name: string
  /** The session file, or the folder or file of stems. */
  path: string
  tracks: SessionTrack[]
  /** Tracks left out: MIDI, buses, folders with no audio of their own. */
  skipped: string[]
  /** What the import can't reproduce exactly. */
  warnings: PlanText[]
  /** Folders to search for files that aren't where the session says. */
  searchDirs: string[]
  /** Tracks map to console channels by number (a console's own multitrack). */
  channelOrder?: boolean
  /** The takes, oldest first, when the session holds more than one. */
  takes?: SessionTake[]
  /** The edit names the console's USB audio device for its inputs: "In N" is USB N. */
  inputsFromMixer?: boolean
}

export interface ParseOptions {
  /** Folders the user pointed at for missing media (and, for Waveform, its project file). */
  mediaFolders: string[]
}

// ---------- audio files ----------

export interface AudioInfo {
  sampleRate: number
  channels: number
  frames: number
  /** Bits per sample, and whether they are floats. */
  bits: number
  float: boolean
  /** How the file stores samples: read here (WAV, AIFF), or decoded by FFmpeg first. */
  container: 'wav' | 'aiff' | 'other'
  /** Plain integer PCM WAV (16-32 bit) the audio process plays where it is. */
  plainPcm: boolean
}

/** Where a file's samples are, for reading them directly. */
export interface SampleLayout {
  dataOffset: number
  bigEndian: boolean
}

// ---------- the plan ----------

/** What the mapping is proposed against: the console (its channel names, USB routing) and its room. */
export interface ImportContext {
  device: RecordingDevice | null
  room: { id: string; name: string } | null
  routingKind: RoutingKind
  /** Channels the console plays into from USB. */
  channels: number
  channelNames: Record<string, string>
  /** The room's mics, sources and performers by channel. */
  stage: Map<number, StageLabel[]>
  /** The console's USB routing now: what each USB channel carries. */
  routing: RoutingSnapshot | null
}

/** One take of an archive edit, for choosing which to import. */
export interface ImportTake {
  id: string
  /** "Take 3", "Take at 1:02:00.0", or "2026-10-18 15:30" for stems named by date. */
  label: string
  /** When it was recorded (its files' time), ISO; null when no file says. */
  date: string | null
  durationMs: number
  files: number
  bytes: number
  /** The rate its files share, or null when they differ. */
  sampleRate: number | null
  sampleRates: number[]
  /** False: files on disk no clip of the edit plays (listed, not importable). */
  inEdit: boolean
}

export interface ImportTrackPlan {
  /** "3", or "3L"/"3R" for the sides of a stereo track. */
  key: string
  name: string
  clips: number
  missingClips: number
  muted: boolean
  /** The rate of its files, when they share one. */
  sampleRate: number | null
  /** A file it can use where it is (at `sampleRate`), instead of a rendered copy. */
  inPlace: string | null
  channel: number | null
  reason: PlanText
  /** Proposed: muted tracks, silent ones and those without a channel start unticked. */
  include: boolean
  /** The console's USB input it was recorded from ("In 5"), when the session says. */
  input?: string
  /** A mix on that USB channel (Main L/R, a bus): a reference to listen to, not channel playback. */
  reference?: boolean
  /** Another channel it could play into: the only recording of that channel's input. */
  alternative?: { channel: number; reason: PlanText }
}

export interface ImportPlan {
  format: SessionFormat
  formatName: string
  name: string
  path: string
  durationMs: number
  /** The session's silence before its first clip, left out. */
  startAtMs: number
  /** The rate most tracks are at: imported at this unless chosen otherwise. */
  sampleRate: number
  sampleRates: number[]
  tracks: ImportTrackPlan[]
  missing: Array<{ ref: string; tracks: string[] }>
  skipped: string[]
  warnings: PlanText[]
  mediaFolders: string[]
  device: { id?: string; name: string } | null
  room: { name: string } | null
  channels: number
  channelNames: Record<string, string>
  /** An archive edit's takes, oldest first; the plan is for `take`. */
  takes?: ImportTake[]
  take?: string
  /** "24 takes from 2025-03 to 2026-10; showing the newest (Take 24, 2026-10-12)". */
  takesSummary?: string
  /** About the mapping by USB input: channels never recorded, copies, the routing used. */
  mappingNotes?: PlanText[]
  /** A recording made on this console before the take, whose saved USB routing maps some tracks differently. */
  routingThen?: {
    recordingId: string
    name: string
    at: string
    differs: PlanText[]
  }
  /** The routing used for the mapping, when not the console's now. */
  routingFrom?: { recordingId: string; name: string; at: string }
}

export interface ImportChoice {
  /** The take to import (ImportTake.id); default the newest. */
  take?: string
  /** Map USB inputs with the routing saved with this recording instead of the console's now. */
  routingFrom?: string
}

export interface ImportOptions extends ImportChoice {
  mediaFolders?: string[]
  name?: string
  sampleRate?: number
  /** Copy every file into the recording's folder, even those it could use in place. */
  copy?: boolean
  /** Changes to the plan, by track key. */
  tracks?: Array<{ key: string; channel?: number | null; include?: boolean }>
}

/** One output of the import: a mono track, or one side of a stereo one. */
export interface ImportOutput {
  key: string
  name: string
  /** Index in session.tracks. */
  track: number
  /** The file channel for each clip: 0/1 for the sides of a stereo track, undefined for mono. */
  side?: 0 | 1
}

/** A session read and its files probed, before a take is chosen. */
export interface ReadSession {
  full: ParsedSession
  infos: Map<string, AudioInfo>
  warnings: PlanText[]
  takes: ImportTake[]
}

/** A session planned for one take (or the whole of it). */
export interface ScannedSession {
  session: ParsedSession
  plan: ImportPlan
  outputs: ImportOutput[]
  infos: Map<string, AudioInfo>
  /** The take the plan is for, when the session holds several. */
  take?: ImportTake
}

// ---------- rendering ----------

export interface RenderClip {
  file: string
  /** Seconds on the recording's timeline. */
  start: number
  length: number
  /** Seconds into the file. */
  offset: number
  /** File seconds per timeline second. */
  rate: number
  /** Linear. */
  gain: number
  fadeIn: number
  fadeOut: number
  /** The file's channel (0 = left); a mono file gives its one channel to any. */
  channel: number
}

export interface RenderTrack {
  out: string
  clips: RenderClip[]
}

// ---------- mapping ----------

/** A name the room's stage has on a channel: the mic wired to it, the source it picks up, or who sings or plays there. */
export interface StageLabel {
  kind: 'mic' | 'source' | 'performer'
  name: string
}

export interface ChannelCandidate {
  channel: number
  /** The console's name for it ("KICK"). */
  name?: string
  /** The room's mics, sources and performers on it ("Kick In", "Bass amp", "Anna"). */
  stage?: StageLabel[]
}

export interface ProposedChannel {
  channel: number | null
  /** Why: 'Channel 1 is "KICK"'. */
  reason: PlanText
}

export interface UsbSource {
  usb: number
  /** The channels whose signal the USB channel carries (none for a mix or an unknown send). */
  channels: number[]
  /** A mix on that USB channel ("Main L", "Bus 3"): a reference, not a channel to play into. */
  mix?: string
  /** What it carries: "Ch 3 'Vox'", "Main L", "In 9 → Ch 1, Ch 14", or that it isn't known. */
  what: PlanText
}

// ---------- browsing ----------

export interface BrowseEntry {
  name: string
  path: string
  kind: 'folder' | 'session' | 'audio' | 'unsupported'
  /** The format ("Waveform (Tracktion)"); for unsupported ones, what to do instead. */
  detail?: PlanText
  size?: number
}

export interface BrowseResult {
  path: string
  parent: string | null
  entries: BrowseEntry[]
  /** Audio files directly in this folder: it can be imported as stems. */
  audioFiles: number
  /** AI Mixing's recordings in this folder (copied from another computer): they come as they were. */
  aiMixingRecordings: number
  places: Array<{ name: string; path: string }>
}
