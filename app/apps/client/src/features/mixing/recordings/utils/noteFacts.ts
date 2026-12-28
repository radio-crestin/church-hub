import type { TFunction } from 'i18next'

import { formatDuration } from './formatDuration'
import type { RecordingNote, RecordingTrack } from '../types'

/** What there is to know of a note beside its text: when, about which track, by whom. */
export function noteFacts(
  { atMs, track, by, agent }: RecordingNote,
  tracks: RecordingTrack[],
  t: TFunction<'mixing'>,
) {
  return {
    time:
      atMs === null ? t('recordings.notes.wholeTake') : formatDuration(atMs),
    track:
      track === null
        ? t('recordings.notes.allTracks')
        : `${track} · ${tracks.find(({ index }) => index === track)?.name ?? ''}`,
    author:
      by === 'agent'
        ? (agent ?? t('recordings.notes.byAgent'))
        : t(`recordings.notes.by.${by}`),
  }
}
