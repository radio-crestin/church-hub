import type { Peak } from './types'

export interface PeakTrack {
  hz: number
  hits: { frame: number; peak: Peak }[]
}

/** Follows each peak through the frames: a peak continues a track within `mergeOctaves` of it. */
export function trackPeaks(
  peaksPerFrame: Peak[][],
  mergeOctaves: number,
): PeakTrack[] {
  const tracks: PeakTrack[] = []
  peaksPerFrame.forEach((peaks, frame) => {
    for (const peak of peaks) {
      const track = tracks.find(
        (t) =>
          Math.abs(Math.log2(t.hz / peak.hz)) <= mergeOctaves &&
          (t.hits[t.hits.length - 1]?.frame ?? frame) < frame,
      )
      if (track) {
        track.hits.push({ frame, peak })
        track.hz = peak.hz
      } else {
        tracks.push({ hz: peak.hz, hits: [{ frame, peak }] })
      }
    }
  })
  return tracks
}
