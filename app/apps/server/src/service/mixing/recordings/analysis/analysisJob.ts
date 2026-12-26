import { analyzeTracks } from './analyzeTracks'
import { spectrogramPicture } from './spectrogramPicture'
import type { AnalysisResult, AnalysisTask, TrackPeaks } from './types'
import { wavPeaks } from './wavPeaks'
import type { HeavyJob } from '../../../heavy-work/types'
import { findRepairs } from '../aiMixing/findRepairs'
import { listSources } from '../aiMixing/listSources'
import { alignTrackFiles } from '../align/alignTrackFiles'

/** Reading one track of a long recording from a slow disk. */
const TRACK_LIMIT_MS = 5 * 60_000

/** Reads recordings' WAVs, here and AI Mixing's: an hour of tracks is seconds of CPU. */
export const analysisJob: HeavyJob<AnalysisTask, AnalysisResult> = (
  task,
  work,
) => {
  const nextTrack = () => work.expect(TRACK_LIMIT_MS)
  nextTrack()
  switch (task.kind) {
    case 'analyze':
      return analyzeTracks(task, nextTrack)
    case 'peaks':
      return Object.fromEntries(
        task.tracks.map((track) => {
          nextTrack()
          const peaks = wavPeaks(track.path, task.bins)
          work.tell({ index: track.index, peaks } satisfies TrackPeaks)
          return [track.index, peaks]
        }),
      )
    case 'sources':
      return listSources(task.folder, task.heard, nextTrack)
    case 'repairs':
      return findRepairs(task.recordings, nextTrack)
    case 'align':
      return alignTrackFiles(task)
    case 'spectrogram':
      return spectrogramPicture(task.path, task.fromMs, task.toMs)
  }
}
