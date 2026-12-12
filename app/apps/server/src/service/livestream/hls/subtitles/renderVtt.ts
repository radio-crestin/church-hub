import { escapeVttText } from './escapeVttText'
import { formatVttTime } from './formatVttTime'
import type { Cue } from './types'

/**
 * A WebVTT file of `cues`. With `firstPts` (the video's first PTS, 90 kHz),
 * it is an HLS subtitles segment: X-TIMESTAMP-MAP puts its 0:00 on the
 * video's first frame.
 */
export function renderVtt(cues: Cue[], firstPts: number | null): string {
  const header =
    firstPts === null
      ? ['WEBVTT']
      : ['WEBVTT', `X-TIMESTAMP-MAP=MPEGTS:${firstPts},LOCAL:00:00:00.000`]
  const blocks = cues
    .map((cue) => ({ ...cue, text: escapeVttText(cue.text) }))
    .filter((cue) => cue.text)
    .map(
      (cue) =>
        `${formatVttTime(cue.start)} --> ${formatVttTime(cue.end)}\n${cue.text}`,
    )
  return `${[header.join('\n'), ...blocks].join('\n\n')}\n`
}
