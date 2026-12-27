import type { ConsoleSession } from '../console/consoleSession'

export type ListenMode = 'pfl' | 'afl'

/** Every solo switch and solo setting as the console had them before a listen: what goes back after it. */
export interface SoloState {
  switches: { address: string; value: string | number }[]
  settings: { address: string; value: string | number }[]
}

/** Who started a listen: a person in Church Hub, or an agent over MCP. */
export interface Listener {
  userId: number | null
  agent: string | null
  /** A capture's own solo, on for its seconds only: one Church Hub left on (a crash) ends when the console connects. */
  forCapture?: true
}

/** The listen on now as kept per console: a reconnect or a restart picks it up again. */
export interface KeptListen {
  /** The saved console's id. */
  consoleId: string
  /** This listen's own: an agent's capture ends only the listen it started. */
  id: string
  /** The strip as the console names it: "ch/05", "bus/1", "lr". */
  strip: string
  /** "Ch 5", "Bus 1", "Main LR". */
  label: string
  soloSwitch: number
  mode: ListenMode | null
  /** The solo setting PFL/AFL goes on for this strip, when it has one. */
  modeAddress: string | null
  /** Unix time in ms. */
  since: number
  by: Listener
  /** The console's solos before the first listen, put back when it ends. */
  saved: SoloState
}

/** The listen on now: one strip soloed alone on the phones, on this connection to its console. */
export interface ListenSession extends KeptListen {
  session: ConsoleSession
}

/** The listen on now, as the app and agents see it; null when nothing is being listened to. */
export interface ListenStatus {
  strip: string
  label: string
  mode: ListenMode | null
  since: number
  by: Listener
  /** The person's own solos, cleared for the listen and put back after it. */
  clearedSolos: string[]
}

/** One loop channel as the audio process heard it (church-hub-audio's listen.stop). */
export interface HeardChannel {
  peakDbfs: number
  rmsDbfs: number
  crestDb: number
  noiseFloorDbfs: number
  /** Each octave's level against the channel's own (dB). */
  bands: { hz: number; db: number }[]
}

/** What a listen heard on the loop's USB channels. */
export interface LoopHeard {
  seconds: number
  droppedFrames: number
  channels: HeardChannel[]
  stereo?: { correlation: number; balanceDb: number }
}
