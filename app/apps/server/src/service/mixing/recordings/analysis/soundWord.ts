import type { Recording } from '../types'

/**
 * What the signal is, when the recording's name or room says so: "Speech" (a sermon, a talk, a reading), "Music"
 * (a band, a rehearsal, a concert), else "Sound". Never a band when nothing says there is one.
 */
export function soundWord(recording: Pick<Recording, 'name' | 'room'>): string {
  const text = `${recording.name} ${recording.room?.name ?? ''}`
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
  if (
    /\b(speech|talk|sermon|lecture|reading|podcast|predica|predici)\b/i.test(
      text,
    )
  ) {
    return 'Speech'
  }
  if (
    /\b(band|concert|gig|rehearsal|repetitie|music|muzica|cor|choir)\b/i.test(
      text,
    )
  ) {
    return 'Music'
  }
  return 'Sound'
}
