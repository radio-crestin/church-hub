/**
 * Where on a channel's path a USB send takes it (X Air's taps; an X32 card output carries an input block, the socket):
 * the socket, the channel's input (after the patch, before any processing), before or after the EQ, after all of its
 * processing before the fader, after the fader, or a mix (Main L/R, a bus).
 */
export type TapPoint =
  | 'socket'
  | 'input'
  | 'pre-eq'
  | 'post-eq'
  | 'pre-fader'
  | 'post-fader'
  | 'mix'
  | 'unknown'

/** A point of a channel's path a capture can ask to listen at (X32: an output's tap, set for the capture's seconds). */
export type TapAt = Extract<
  TapPoint,
  'input' | 'pre-eq' | 'post-eq' | 'pre-fader' | 'post-fader'
>

/** What one USB send carries as the routing stands now. */
export interface UsbSend {
  /** 1-based; 0 for a point of the virtual mixer, which no send carries. */
  usb: number
  /** "Ch 3 'Pastor'", "In 14", "Main L". */
  label: string
  /** The channel whose signal it is, when it is a channel's. */
  channel?: number
  point: TapPoint
  /** The tap as the console names it: X Air IN, PREEQ, POSTEQ, PRE, POST; X32 IN/LC, <-EQ, EQ->, PRE, POST (+M muted with the channel). */
  tap?: string
}

/** One track of a capture: a USB send's audio in a WAV. */
export interface CaptureTrack extends UsbSend {
  /** 1-based, in the capture. */
  track: number
  path: string
}

/**
 * Audio taken for the mix analysis: its own short recording of the USB sends (as routed, or at a tap point set for
 * it), a window of a running recording, or a channel's track as a change would make it (audio_simulate).
 */
export interface Capture {
  id: string
  /**
   * `recording`: the running recording's own files (nothing more is captured); `usb`: the USB sends;
   * `virtual`: points of the virtual mixer; `simulated`: one track rendered from another capture's or a recording's (`simulatedFrom`).
   */
  source: 'recording' | 'usb' | 'virtual' | 'simulated'
  recordingId?: string
  simulatedFrom?: {
    captureId?: string
    recordingId?: string
    track: number
    proposalId?: string
  }
  consoleKey: string
  sampleRate: number
  /** Where the window starts in the files (s) and how long it is. */
  startS: number
  durationS: number
  tracks: CaptureTrack[]
  /** What was asked for and isn't on a USB send now, and why. */
  missing: string[]
  /** What someone in the room may have heard change while it captured at a tap point (a borrowed output); English, for agents. */
  warnings: string[]
  createdAt: string
}
