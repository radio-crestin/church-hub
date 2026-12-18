import { channelsText } from '../../planText/channelsText'
import { type PlanText, text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import type { RecordingTrack } from '../types'

/** What a virtual soundcheck says about the channels tracks play into by default: none or several took the input. */
export function channelNotes(tracks: RecordingTrack[]): PlanText[] {
  const notes: PlanText[] = []
  for (const t of tracks) {
    const params = {
      track: t.index,
      input: rawText(t.input),
      channel: t.channel,
    }
    if (t.channels.length === 0) {
      notes.push(text('note.trackNoChannel', params))
    } else if (t.channels.length > 1) {
      notes.push(
        text('note.trackSharedInput', {
          ...params,
          others: channelsText(t.channels.slice(1)),
        }),
      )
    }
  }
  return notes
}
