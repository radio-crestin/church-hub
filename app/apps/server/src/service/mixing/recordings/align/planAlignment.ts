import { recordedHere } from './recordedHere'
import {
  type Alignment,
  type AlignmentPlan,
  CM_PER_MS,
  MIN_CHANNEL_DELAY_MS,
  RELIABLE_CORRELATION,
  SAME_TIME_MS,
} from './types'
import { parameterMeta } from '../../console/consoleParameters'
import { readMixValues } from '../../console/readMixValues'
import { text } from '../../planText/planText'
import type { Recording, RecordingTrack } from '../types'

const round1 = (ms: number) => Math.round(ms * 10) / 10

/**
 * The console values that line B up with A. A recording's tracks are the inputs as they come in (USB carries the
 * source, before the channel's polarity and delay), so the plan is absolute: B's polarity opposite A's when they are
 * inverted, and the earlier channel delayed by the gap plus any delay the later one already has. X32 only for the
 * delay (an X Air channel has none); one channel per track; the console it was recorded on.
 */
export async function planAlignment(
  recording: Recording,
  a: RecordingTrack,
  b: RecordingTrack,
  result: Alignment,
): Promise<AlignmentPlan> {
  if (result.correlation < RELIABLE_CORRELATION) {
    return {
      changes: [],
      manual: [text('align.unsure')],
    }
  }
  const here = recordedHere(recording)
  if ('notHere' in here) return { changes: [], manual: [here.notHere] }
  const [chA, chB] = [a.channels, b.channels].map((c) =>
    c.length === 1 ? c[0] : undefined,
  )
  if (chA === undefined || chB === undefined) {
    return {
      changes: [],
      manual: [text('align.oneChannel')],
    }
  }
  const channel = (number: number) => ({ kind: 'channel' as const, number })
  const hasDelay = parameterMeta(here.kind, '/ch/01/delay/time') !== undefined
  const params = ['preamp/invert', 'delay/on', 'delay/time'] as const
  const reads = [chA, chB].flatMap((n) =>
    params
      .filter((p) => hasDelay || p === 'preamp/invert')
      .map((param) => ({ target: channel(n), param })),
  )
  const now = await readMixValues(reads)
  const value = (n: number, param: string) =>
    now[reads.findIndex((r) => r.target.number === n && r.param === param)]
  const plan: AlignmentPlan = { changes: [], manual: [] }
  if (result.inverted) {
    plan.changes.push({
      target: channel(chB),
      param: 'preamp/invert',
      value: value(chA, 'preamp/invert') !== true,
      purpose: text('align.invert', { name: b.name, other: a.name }),
    })
  }
  const gap = Math.abs(result.delayMs)
  if (gap < SAME_TIME_MS) return plan
  const [early, late, earlyTrack, lateTrack] =
    result.delayMs > 0 ? [chA, chB, a, b] : [chB, chA, b, a]
  if (!hasDelay) {
    plan.manual.push(
      text('align.noDelay', {
        early: earlyTrack.name,
        late: lateTrack.name,
        cm: Math.round(gap * CM_PER_MS),
      }),
    )
    return plan
  }
  const lateDelay =
    value(late, 'delay/on') === true ? Number(value(late, 'delay/time')) : 0
  const ms = round1(gap + lateDelay)
  if (ms < MIN_CHANNEL_DELAY_MS) {
    plan.manual.push(
      text('align.tooShort', { ms: gap, min: MIN_CHANNEL_DELAY_MS }),
    )
    return plan
  }
  plan.changes.push(
    {
      target: channel(early),
      param: 'delay/on',
      value: true,
      purpose: text('align.delayOn', { name: earlyTrack.name }),
    },
    {
      target: channel(early),
      param: 'delay/time',
      value: ms,
      purpose: text('align.delayTime', {
        name: earlyTrack.name,
        ms,
        other: lateTrack.name,
      }),
    },
  )
  return plan
}
