/** What makes the sound a channel is judged on: a performer, the USB test signal, a phone at the mic. */
export type InputSource = 'live' | 'usb' | 'phone'

export type InputVerdict =
  | 'no-signal'
  | 'too-low'
  | 'low'
  | 'ok'
  | 'hot'
  | 'clipping'
  | 'unsteady'

/** What one channel read over a listening window. */
export interface ChannelLevels {
  channel: number
  peakDbfs: number
  /** Mean of every reading, pauses included: not what to judge on. */
  averageDbfs: number
  /** Mean of the readings that had signal; the peak stands in when unknown. */
  activeDbfs?: number
  noiseFloorDbfs?: number
  /** The floor was read before the source started. */
  floorFromPreRoll?: boolean
  activeFraction?: number
}

/** The levels of one channel as a check reports them. */
export interface ReportedLevel {
  peakDbfs: number
  activeDbfs: number
  noiseFloorDbfs?: number
  activeFraction?: number
  /** What this mic at this gain should give with the phone at the grille. */
  expectedDbfs?: number
  /** Negative: quieter than expected. */
  versusExpectedDb?: number
  gainDb?: number
  trimDb?: number
}

/** One mic's check: its level, its verdict and what to tell the person at the mic. */
export interface InputCheck {
  channel: number
  /** Set for a channel listed only to compare: judged on its own level, never on patching. */
  role?: 'reference'
  level: ReportedLevel
  /** Whole-window mean, pauses included. Secondary: judge on level.activeDbfs. */
  averageDbfs: number
  verdict: InputVerdict
  /** The channel that heard it instead while this one sat at its floor: a patching mistake. */
  louderOn?: number
  /** Another channel's source heard lower: bleed from the next mic, normal on an open stage. */
  bleed?: { from: number; belowDb: number }
  /** A compared channel louder than this reference one: information, not a fault. */
  louderReference?: { from: number; belowDb: number }
  /** The trim change that puts the peak at -18 dBFS (for the real source, not the phone). */
  suggestedTrimDb?: number
  /** Set when the session compared this mic with others of its model. */
  outlier?: { belowMedianDb: number; model: string; comparedWith: number }
  advice: string
  /** Set when nothing said whether this channel is the one under test. */
  note?: string
}
