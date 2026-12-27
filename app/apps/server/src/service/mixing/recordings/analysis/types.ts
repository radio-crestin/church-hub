import type {
  HeardBefore,
  RepairPlan,
  SourceRecording,
  ToCheck,
} from '../aiMixing/types'
import type { Alignment } from '../align/types'
import type { RecordingTrack } from '../types'

/** Where a WAV's samples are and how they are stored. */
export interface WavInfo {
  sampleRate: number
  bitDepth: number
  channels: number
  /** IEEE float samples (32 or 64-bit) rather than integer PCM. */
  float: boolean
  dataOffset: number
  dataBytes: number
  durationMs: number
}

export interface Spectrum {
  /** Octave bands, dB relative to the loudest band (0). */
  bands: Array<{ hz: number; db: number }>
  /** The strongest frequency. */
  dominantHz: number
  /** Where the energy sits on average: low for bass and kick, high for hats and cymbals. */
  centroidHz: number
}

export interface TrackLevels {
  peakDbfs: number
  rmsDbfs: number
  /** Peak over RMS: high for drums, low for compressed or sustained sounds. */
  crestDb: number
  /** Samples at full scale. */
  clippedSamples: number
  firstClipMs: number | null
  /** Average sample value: should be ~0. */
  dcOffset: number
  /** The quiet level between notes (10th percentile of 100 ms windows). */
  noiseFloorDbfs: number
  /** Share of the time with signal above -50 dBFS. */
  activePercent: number
  /** Start of the loudest 100 ms. */
  loudestAtMs: number
  /** The 99th percentile of the 100 ms peaks: the level to set a gain by, so one knock doesn't. */
  p99Dbfs: number
  /** RMS of each 100 ms window, dBFS. */
  windows: Float32Array
  /** Peak of each 100 ms window, dBFS. */
  peaks: Float32Array
}

export interface Section {
  startMs: number
  endMs: number
  peakDb: number
  /** The loudest section: the one to listen to before changing a gain. */
  loudest?: true
}

export interface TrackReport {
  index: number
  name: string
  channel: number
  link?: RecordingTrack['link']
  levels: Omit<TrackLevels, 'windows' | 'peaks'>
  /** Peak and 99th percentile over the loudest section (the level to set a gain by). */
  loudestSection?: { peakDbfs: number; p99Dbfs: number }
  spectrum: Spectrum | null
  /** What stands out ("clips …", "low: …", "silent"); empty when it looks fine. */
  findings: string[]
}

export interface RecordingAnalysis {
  recordingId: string
  name: string
  fromMs: number
  toMs: number
  tracks: TrackReport[]
  /** Tracks with nothing on them (unused inputs). */
  silentTracks: number[]
  /** The sections with signal (at most 12, the longest; the loudest marked): loop one in playback. */
  sections: Array<Section & { label: string }>
  /** Shorter sections left out of `sections`. */
  moreSections: number
  /** The mix's loudness over time (dBFS, the loudest 100 ms of each step). */
  timeline: Array<{ atMs: number; db: number }>
  /** The main points, in words. */
  summary: string[]
}

/** A track's file for the worker. */
export interface TrackFile {
  index: number
  path: string
}

/** Each track's peaks (0..1), by track number: none for a file that is missing or damaged. */
export type Peaks = Record<number, number[]>

/** One track's peaks, told as soon as it is read. */
export interface TrackPeaks {
  index: number
  peaks: number[]
}

/** What the analysis helper is asked (analysisJob). */
export type AnalysisTask =
  | {
      kind: 'analyze'
      tracks: TrackFile[]
      fromMs: number
      toMs?: number
      points: number
    }
  | { kind: 'peaks'; tracks: TrackFile[]; bins: number }
  | { kind: 'sources'; folder: string | undefined; heard: HeardBefore }
  | { kind: 'repairs'; recording: ToCheck }
  | { kind: 'spectrogram'; path: string; fromMs: number; toMs?: number }
  | {
      kind: 'align'
      pathA: string
      pathB: string
      fromMs: number
      toMs: number
      maxLagMs: number
    }

/** The worker's analysis: per track, before names and words are added. */
export interface AnalyzedTracks {
  toMs: number
  tracks: Array<{
    index: number
    levels: TrackReport['levels']
    loudestSection?: TrackReport['loudestSection']
    spectrum: Spectrum | null
    findings: string[]
  }>
  sections: Array<Section & { label: string }>
  moreSections: number
  timeline: RecordingAnalysis['timeline']
}

export interface SpectrogramPicture {
  png: Uint8Array
  width: number
  height: number
  /** Each row's frequency, top (highest) to bottom. */
  rows: number[]
  columns: number
  durationMs: number
}

/** What the helper answers a task with. */
export type AnalysisResult<T extends AnalysisTask = AnalysisTask> = T extends {
  kind: 'analyze'
}
  ? AnalyzedTracks
  : T extends { kind: 'peaks' }
    ? Peaks
    : T extends { kind: 'sources' }
      ? SourceRecording[]
      : T extends { kind: 'repairs' }
        ? RepairPlan | null
        : T extends { kind: 'align' }
          ? Alignment | { refused: string }
          : SpectrogramPicture
