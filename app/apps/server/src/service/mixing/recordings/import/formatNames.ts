import type { SessionFormat } from './types'

/** How each session format is shown. */
export const FORMAT_NAMES: Record<SessionFormat, string> = {
  waveform: 'Waveform (Tracktion)',
  reaper: 'Reaper',
  ableton: 'Ableton Live',
  stems: 'Stems',
  multichannel: 'Multichannel WAV',
}
