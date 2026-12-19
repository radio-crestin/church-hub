import type { InputVerdict } from '../signal/levels/types'
import type { ConsoleKind } from '../types'

/**
 * How the computer hears a measurement mic: through a console input whose
 * USB audio carries it (`mixer`), or through an audio interface or a USB mic
 * (`usb-interface`), set up by hand.
 */
export type CaptureRoute = 'mixer' | 'usb-interface'

/** The measurement mic. */
export interface CaptureMic {
  /** "Behringer ECM8000". */
  name: string
  /** Its equipment profile, once Church Hub keeps them (AI Mixing's equipment_add_profile). */
  profileId?: string
  /** XLR into a preamp, or a USB mic that is its own interface. */
  connection: 'xlr' | 'usb'
  /** A condenser needs phantom power; it is silent without it. */
  needsPhantom: boolean
}

/** The mic's calibration: what corrects its response, and how loud 94 dB SPL reads. */
export interface MicCalibration {
  /** Where the calibration table comes from: a file path or URL. */
  source?: string
  type: 'generic' | 'per-unit'
  serial?: string
  /** 0 = capsule pointing at the speaker, 90 = pointing at the ceiling. */
  orientationDeg?: 0 | 90
  /** dBFS the capture reads for a 94 dB SPL tone (a calibrator or an SPL meter): turns levels into dB SPL. */
  dbfsAt94DbSpl?: number
}

/** The console input the mic is plugged into, and what configuring it changed. */
export interface CaptureMixerInput {
  /** The saved console's id (osc_list_devices). */
  consoleId: string
  kind: ConsoleKind
  /** The input socket the mic is plugged into (1-based). */
  input: number
  /** The channel strip that takes the input (X Air: read from the console; X32: the input's number). */
  channel?: number
  /** The USB send that carries it to the computer (X Air: read from the console; X32: the input's number). */
  usbChannel?: number
  phantom: boolean
  gainDb: number
  /** When capture_configure_mixer_input applied and verified the routing (ISO time). */
  configuredAt?: string
  /** The change sets capture_configure_mixer_input wrote (Changes), oldest first: the restore undoes them. */
  changeGroups?: string[]
}

/** The computer's side: the audio device and channel it records the mic from. */
export interface ComputerAudio {
  /** "XR18", "X-USB", "Scarlett 2i2 USB" (capture_list_audio_devices, once the audio process is in). */
  inputDevice: string
  /** The device's channel carrying the mic (1-based). */
  inputChannel: number
  sampleRate: number
  /** The device that plays the stimulus; default: the input device (keeps capture sample-synchronous). */
  outputDevice?: string
  /** A loopback input channel carrying the stimulus back, for absolute latency. */
  referenceChannel?: number
}

/** The last level check of the mic (capture_level_check). */
export interface LevelCheck {
  /** ISO time. */
  date: string
  peakDbfs: number
  /** The level while the source sounded (pauses gated out). */
  activeDbfs: number
  noiseFloorDbfs?: number
  verdict: InputVerdict
  advice: string
  /**
   * Where it was read: the console's input meter of the mic's channel, or a
   * dry run. The computer's own capture comes with the audio process (CH-292).
   */
  source: 'console-meter' | 'simulated'
}

export interface CaptureSetup {
  /** Stable: from the mic and the route (`ecm8000-mixer`), never from the name, so a rename keeps it. */
  id: string
  name: string
  /** Names it had before a rename: they still find it. */
  previousNames: string[]
  mic: CaptureMic
  calibration?: MicCalibration
  route: CaptureRoute
  mixer?: CaptureMixerInput
  computer: ComputerAudio
  /** The usb-interface route: which input, where phantom and gain are set by hand. */
  interfaceNotes?: string
  lastLevelCheck?: LevelCheck
  /** ISO times. */
  createdAt: string
  updatedAt: string
}
