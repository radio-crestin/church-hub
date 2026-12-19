import type { MixerChange } from './types'
import { formatClock } from '../analysis/formatClock'

/** "2:14.0 Ch 5 (Vocal) Comp Threshold -18 dB → -24 dB (console)", "… (Claude Code, ai: lead vocal harsh)". */
export function changeLine(change: MixerChange): string {
  const who = [
    change.by ? `${change.by}, ${change.source}` : change.source,
    change.reason,
  ]
    .filter(Boolean)
    .join(': ')
  return `${formatClock(change.t)} ${change.name} ${change.oldDisplay} → ${change.newDisplay} (${who}${change.paused ? ', while paused' : ''})`
}
