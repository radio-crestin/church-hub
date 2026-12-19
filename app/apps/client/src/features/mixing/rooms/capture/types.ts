/** How the computer hears a measurement mic (capture_list_setups, capture_get_setup). */
export interface CaptureSetup {
  id: string
  name: string
  mic: { name: string; connection: 'xlr' | 'usb'; needsPhantom: boolean }
  calibration?: { type: 'generic' | 'per-unit'; serial?: string }
  route: 'mixer' | 'usb-interface'
  mixer?: {
    consoleId: string
    input: number
    channel?: number
    phantom: boolean
    gainDb: number
    /** ISO time; set while the console holds the setup's values. */
    configuredAt?: string
  }
  computer: { inputDevice: string; inputChannel: number; sampleRate: number }
  lastLevelCheck?: LevelCheck
}

export type InputVerdict =
  | 'no-signal'
  | 'too-low'
  | 'low'
  | 'ok'
  | 'hot'
  | 'clipping'
  | 'unsteady'

export interface LevelCheck {
  /** ISO time. */
  date: string
  peakDbfs: number
  activeDbfs: number
  verdict: InputVerdict
  /** A preamp gain for a -18 dBFS peak, when the level is off. */
  suggestedGainDb?: number
  /** An interface setup's mic: how far to turn the interface's own gain, when the level is off. */
  gainChangeDb?: number
}
