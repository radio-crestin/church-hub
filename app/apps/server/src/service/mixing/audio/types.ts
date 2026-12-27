/** A sound card, as the audio process lists it (audio-io's DeviceInfo). */
export interface AudioDevice {
  /** Stable id to save and open by: `<host>:<device>`, or `null`. */
  id: string
  name: string
  /** The host API it comes through: CoreAudio, WASAPI, ASIO, PulseAudio (PipeWire too), ALSA, Null. */
  host: string
  inputs: number
  outputs: number
  sampleRates: number[]
  /** The rate it runs at now: a stream follows it. */
  defaultSampleRate: number | null
  bufferSizes: { min: number; max: number } | null
  /** Looks like a Behringer/Midas mixer's USB interface. */
  mixer: boolean
  defaultInput: boolean
  defaultOutput: boolean
  /** Keys the app translates: `wasapi-8-channels`. */
  notes: string[]
}

/** An id-less line from the audio process, or `process.exited` when it stops. */
export interface AudioEvent {
  event: string
  [field: string]: unknown
}
