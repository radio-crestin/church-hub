import type { RenderOp } from './types'

const signed = (db: number) => `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`

/** An op in a few words: "bell 320 Hz -6.0 dB Q 1.4". */
export function describeOp(op: RenderOp): string {
  switch (op.kind) {
    case 'gain':
      return `gain ${signed(op.db)}`
    case 'highpass':
    case 'lowpass':
      return `${op.kind === 'highpass' ? 'high-pass' : 'low-pass'} ${Math.round(op.hz)} Hz${op.q ? ` Q ${op.q}` : ''}`
    case 'compressor':
      return `compressor ${op.thresholdDb} dB ${op.ratio}:1, knee ${op.kneeDb ?? 0} dB, attack ${op.attackMs} ms, release ${op.releaseMs} ms, makeup ${signed(op.makeupDb ?? 0)}`
    case 'gate':
      return `gate ${op.thresholdDb} dB, range ${op.rangeDb} dB, attack ${op.attackMs} ms, hold ${op.holdMs} ms, release ${op.releaseMs} ms`
    default:
      return `${op.kind} ${Math.round(op.hz)} Hz ${signed(op.db)} Q ${op.q}`
  }
}
