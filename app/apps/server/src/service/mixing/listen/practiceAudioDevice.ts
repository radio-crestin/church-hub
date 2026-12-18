import type { AudioDevice } from '../audio/types'

/**
 * The practice mixer's USB card (audio-io practice.rs): opened by id, never
 * listed; a band plays on its 32 inputs at 48 kHz.
 */
export const PRACTICE_AUDIO_DEVICE: AudioDevice = {
  id: 'practice',
  name: 'Practice mixer USB',
  host: 'Null',
  inputs: 32,
  outputs: 32,
  sampleRates: [48000],
  defaultSampleRate: 48000,
  bufferSizes: null,
  mixer: true,
  defaultInput: false,
  defaultOutput: false,
  notes: [],
}
