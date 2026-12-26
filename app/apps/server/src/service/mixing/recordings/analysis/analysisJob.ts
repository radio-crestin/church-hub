import { analyzeTracks } from './analyzeTracks'
import { spectrogramPicture } from './spectrogramPicture'
import type { AnalysisResult, AnalysisTask } from './types'
import { wavPeaks } from './wavPeaks'
import type { HeavyJob } from '../../../heavy-work/types'
import { alignTrackFiles } from '../align/alignTrackFiles'

/** Reading one track of a long recording from a slow disk. */
const TRACK_LIMIT_MS = 5 * 60_000

/** Reads a recording's WAVs: an hour of tracks is seconds of CPU. */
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
          return [track.index, wavPeaks(track.path, task.bins)]
        }),
      )
    case 'align':
      return alignTrackFiles(task)
    case 'spectrogram':
      return spectrogramPicture(task.path, task.fromMs, task.toMs)
  }
}
