import type { RecordingTrack } from '../types'

/** What a virtual soundcheck says about the channels tracks play into by default: none or several took the input. */
export function channelNotes(tracks: RecordingTrack[]): string[] {
  const notes: string[] = []
  for (const t of tracks) {
    if (t.channels.length === 0) {
      notes.push(
        `Track ${t.index} (${t.input}) plays into Ch ${t.channel}: no channel took ${t.input} when it was recorded.`,
      )
    } else if (t.channels.length > 1) {
      notes.push(
        `Track ${t.index} (${t.input}) plays into Ch ${t.channel}; ${t.channels
          .slice(1)
          .map((c) => `Ch ${c}`)
          .join(', ')} also took ${t.input} when it was recorded.`,
      )
    }
  }
  return notes
}
