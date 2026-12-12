import { escapeVttText } from './escapeVttText'
import { formatVttTime } from './formatVttTime'
import type { Cue } from './types'

/**
 * Where an HLS subtitles segment's timeline meets the video's: the video
 * PTS (90 kHz) at `localSeconds` on the cues' timeline.
 */
export interface TimestampMap {
  pts: number
  localSeconds: number
}

/**
 * A WebVTT file of `cues`. With `map`, it is an HLS subtitles segment:
 * X-TIMESTAMP-MAP ties its timeline to the video's PTS.
 */
export function renderVtt(cues: Cue[], map: TimestampMap | null): string {
  const header = map
    ? [
        'WEBVTT',
        `X-TIMESTAMP-MAP=MPEGTS:${map.pts},LOCAL:${formatVttTime(map.localSeconds)}`,
      ]
    : ['WEBVTT']
  const blocks = cues
    .map((cue) => ({ ...cue, text: escapeVttText(cue.text) }))
    .filter((cue) => cue.text)
    .map(
      (cue) =>
        `${formatVttTime(cue.start)} --> ${formatVttTime(cue.end)}\n${cue.text}`,
    )
  return `${[header.join('\n'), ...blocks].join('\n\n')}\n`
}
