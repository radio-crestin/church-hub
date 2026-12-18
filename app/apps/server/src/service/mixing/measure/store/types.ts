import type { MeasureStep } from '../types'

/**
 * A room measurement's files, in `<room>/measurements/<id>/`: what was
 * captured (session.json, written by measure_speakers), what the analysis
 * found (results.json, written by the acoustics analysis: corrections read
 * its suggestions) and the corrections applied from it (corrections.json).
 */

/** One processor or source on the measured path: what it was, what it was during the sweep, and after. */
export interface PathEntry {
  at: string
  item: string
  found: string
  during?: string
  restored?: string
}

/** Every polarity flip in the path the sweep took, read off the console before it. */
export interface CaptureChain {
  stimulusInvert: 'ON' | 'OFF' | null
  stimulusInvertNormally: 'ON' | 'OFF' | null
  /** Where the mic was tapped: 'AIN' is the raw input, before the mic channel's own polarity. */
  micTap: string | null
  micInvert: 'ON' | 'OFF' | null
  engine: boolean
  reference: boolean
  neutralised?: PathEntry[]
}

/** An impulse response's peak-to-noise, broadband and per octave band (dB). */
export interface IrSnr {
  broadband: number | null
  bands: Record<string, number>
  unplayed?: string[]
}

/** One speaker captured at one mic position. */
export interface CaptureRecord {
  speakerId: string
  micPositionId: string
  dir: string
  ir: string
  recording: string
  sampleRate: number
  levelDbfs: number
  peakDbfs: number
  irSnrDb?: IrSnr
  recordingSnrDb?: number
  snrDb?: number
  arrivalMs: number
  polarity: { sign: string; confidence: number }
  chain?: CaptureChain
  synchronized: boolean
  simulated: boolean
  warnings: string[]
  stimulus?: { strip: string; plays: string; note?: string }
  routing?: {
    bus?: number
    linkedPair?: string
    feed: string
    panLawDb?: number
  }
  routingNotes?: string[]
  rampMeters?: {
    index: number
    levelDbfs: number
    capturePeakDbfs?: number
    strip?: number
    output?: number
    mic?: number
  }[]
  path?: PathEntry[]
  /** ISO time. */
  date: string
}

/** session.json: what was captured with which setup. */
export interface MeasurementSession {
  id: string
  roomId: string
  setupId: string
  micId: string
  calibrationFile?: string
  calibration?: {
    type: string
    serial?: string
    orientationDeg?: number
    source: string
    importedAt: string
  }
  kind: 'sweep' | 'verification'
  /** ISO time. */
  createdAt: string
  captures: CaptureRecord[]
}

/** One suggested EQ band. */
export interface PeqBand {
  type: 'PEQ' | 'LShv' | 'HShv'
  freqHz: number
  gainDb: number
  q: number
  reason?: string
}

/** What the analysis suggests for one speaker. */
export interface SpeakerSuggestions {
  peq?: PeqBand[]
  delayMs?: number
  invertPolarity?: boolean
  gainDb?: number
}

/**
 * results.json, as the analysis writes it: only what Church Hub reads is
 * typed; the rest (curves, modes, RT60, plots) is kept as written.
 */
export interface MeasurementResults {
  speakers: Record<string, { suggestions?: SpeakerSuggestions }>
  alignment?: { reliable?: boolean; unreliableBecause?: string[] }
  [key: string]: unknown
}

/** The corrections for one speaker's mix. */
export interface SpeakerCorrectionPlan {
  speakerId: string
  /** The saved console they are written to. */
  consoleId: string
  /** The mix whose EQ and fader tune the speaker: `/bus/03`, `/lr`. */
  eqPrefix: string
  steps: MeasureStep[]
  /** What the console can't do: the user sets it elsewhere. */
  manual: string[]
}

/** corrections.json: the corrections applied from this measurement and not undone yet. */
export interface MeasurementCorrections {
  measurementId: string
  /** ISO time of the last apply. */
  appliedAt: string
  /** The change sets measure_apply_corrections wrote (Changes), oldest first: the undo undoes them. */
  changeSets: string[]
  /** What was set on the console, per mix: the suggestions with any override in place. */
  plans: SpeakerCorrectionPlan[]
  /** speakerId → the values a person set in place of the suggestions, when they did. */
  override?: Record<
    string,
    Pick<SpeakerSuggestions, 'peq' | 'gainDb' | 'delayMs'>
  >
}
