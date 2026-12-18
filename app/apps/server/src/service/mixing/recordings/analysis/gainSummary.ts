import type { GainSuggestion } from './gainTypes'
import { recordingDate } from './recordingDate'
import { PEAK_LIMIT_DBFS } from './suggestGain'
import type { Recording } from '../types'

const signed = (db: number) => `${db > 0 ? '+' : ''}${db} dB`

/** "The recording of 2026-10-18 would change 2 gains: Ch 5 'Vox 1' -9 dB (at today's gain it would peak at -2 dBFS), …" */
export function gainSummary(
  channels: GainSuggestion[],
  recording: Pick<Recording, 'startedAt' | 'createdAt'>,
): string[] {
  const moves = channels.filter((c) => c.changeDb !== 0)
  const what = `The recording of ${recordingDate(recording)}`
  if (!moves.length)
    return [`${what} agrees with the gains: none needs to change.`]
  const line = (c: GainSuggestion) =>
    `Ch ${c.channel} '${c.name}' ${signed(c.changeDb + c.remainingDb)}` +
    (c.peakNowDbfs !== null && c.peakNowDbfs > PEAK_LIMIT_DBFS
      ? ` (at today's gain it would peak at ${c.peakNowDbfs} dBFS)`
      : '')
  const hot = moves.filter((c) => c.changeDb < 0)
  return [
    `${what} would change ${moves.length} ${moves.length === 1 ? 'gain' : 'gains'}: ${moves.map(line).join(', ')}.`,
    ...(hot.length
      ? [
          `${hot.length === 1 ? 'One is' : `${hot.length} are`} too hot for the real event: a live test with a speaking voice reads lower than singers on the night.`,
        ]
      : []),
    'Listen to the loudest section first; change one gain at a time, at most 6 dB, after the user agrees.',
  ]
}
