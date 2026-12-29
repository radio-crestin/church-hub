/** A listener's socket as the monitor hub sends to it. */
export interface MonitorSink {
  /** Binary Opus packets and JSON text; false when it was dropped (closed). */
  send: (message: string | Uint8Array) => boolean
  /** Bytes queued behind backpressure: a listener too far behind skips packets. */
  bufferedAmount: () => number
  close: (code: number, reason: string) => void
}

/** What a listener's socket hears first: the stream's shape, then binary packets. */
export interface MonitorStreamStart {
  type: 'start'
  mixKey: string
  label: string
  sampleRate: number
  channels: number
  /** Samples per channel in each packet. */
  frame: number
}

/** One mix streamed while someone listens: from the console's USB, or Church Hub's own broadcast mix. */
export interface MonitorStream {
  mixKey: string
  listeners: Set<MonitorSink>
  /** The audio process's monitor id, once started. */
  audioId: number | null
  start: MonitorStreamStart | null
}

/** Why a stream ended or was refused, as a code the app says in the person's language. */
export type MonitorEndCode =
  | 'noConsole'
  /** Another console was connected, or this one disconnected, while it played. */
  | 'consoleChanged'
  | 'noSoloLoop'
  | 'soloNotOnUsb'
  | 'noMix'
  | 'notOnUsb'
  | 'mixOff'
  | 'noPart'
  | 'noAudioDevice'
  /** The mix is on a USB channel past those the computer's card has (Windows' own driver has 8). */
  | 'channelNotOnCard'
  /** The sound card is there and won't open: another program may hold it. */
  | 'cardNotOpened'
  | 'audioProcess'
  | 'usbLost'
  | 'released'
  | 'lost'
  /** The listener's account may not hear it any more. */
  | 'refused'

/** What a listener hears before its socket closes: the code, and the server's words for logs and agents. */
export interface MonitorEnd {
  code: MonitorEndCode
  message: string
}
