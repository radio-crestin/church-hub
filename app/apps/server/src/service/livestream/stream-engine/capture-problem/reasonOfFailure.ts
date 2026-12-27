import type { CaptureProblem } from '../types'

/**
 * FFmpeg's words when a device doesn't open, as DirectShow (Windows),
 * AVFoundation (macOS), V4L2 and PulseAudio (Linux) put them. DirectShow
 * says "Could not run graph" when Windows refuses to start a device it found
 * and agreed a format with: nearly always, another program holds it.
 */
const WORDS: [CaptureProblem['reason'], RegExp][] = [
  ['denied', /Permission denied|not authorized|input device: Cannot use /i],
  [
    'busy',
    /Could not run graph|Device or resource busy|in use by another application/i,
  ],
  [
    'missing',
    /Could not find \w+ device|No such (file or directory|device|entity)|(Video|Audio) device not found/i,
  ],
]

/** Why one device, opened alone, failed: `failed` when FFmpeg's log doesn't tell. */
export function reasonOfFailure(log: string): CaptureProblem['reason'] {
  return WORDS.find(([, words]) => words.test(log))?.[0] ?? 'failed'
}
