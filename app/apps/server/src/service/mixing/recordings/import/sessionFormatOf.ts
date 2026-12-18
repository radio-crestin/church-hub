import { isAudioFile } from './isAudioFile'
import type { SessionFormat } from './types'

/** The format a file is by its name, or null when it isn't one an import reads. */
export function sessionFormatOf(target: string): SessionFormat | null {
  const lower = target.toLowerCase()
  if (lower.endsWith('.tracktionedit') || lower.endsWith('.trkedit'))
    return 'waveform'
  if (lower.endsWith('.rpp') || lower.endsWith('.rpp-bak')) return 'reaper'
  if (lower.endsWith('.als')) return 'ableton'
  if (isAudioFile(target)) return 'stems'
  return null
}
