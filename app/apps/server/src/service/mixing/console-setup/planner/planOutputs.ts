import { consoleName } from './consoleName'
import type { Draft } from './draft'
import { mainStrip } from './stripPaths'
import type { BusPlan, MatrixPlan, OutputPlan } from '../types'

const LIMITER_WHY =
  'protection only: it should never work during the service, but it catches a dropped mic or a feedback burst before the amps and speakers do'

/** X32 matrices asked for (fills, a recorder), fed from the main mix. */
function planMatrices(draft: Draft): MatrixPlan[] {
  const wanted = draft.request.options?.matrices ?? []
  if (wanted.length && draft.limits.matrices === 0) {
    draft.manualSteps.push(
      'X Air has no matrices: feed fills or a recorder from a bus, or from the main outputs.',
    )
    return []
  }
  return wanted.flatMap((w, i): MatrixPlan[] => {
    const matrix = i + 1
    if (matrix > draft.limits.matrices) {
      draft.warnings.push(`No matrix left for ${w.name}.`)
      return []
    }
    return [
      {
        matrix,
        name: consoleName(w.name),
        kind: w.kind,
        why:
          w.kind === 'fill'
            ? 'fed from the main mix so the fill follows it; delay and EQ it on the matrix, not the main'
            : "a copy of the main mix for a recorder, independent of the PA's level",
      },
    ]
  })
}

/**
 * The protection limiter on Main LR (Church Hub's rooms don't say yet which
 * mix drives the PA, so it is always the main) and on each monitor bus,
 * matrices asked for, and what the setup leaves alone on purpose.
 */
export function planOutputs(draft: Draft, buses: BusPlan[]): OutputPlan {
  const monitors = buses.filter((b) => b.kind === 'monitor')
  const kept = [
    'Main and monitor-bus EQ: left as they are (that is where speaker tuning lives).',
    'Preamp gain and phantom power: set during the line check, by ear and meter, never blind.',
    'Faders and mutes: left where they are; the setup changes no level the congregation hears.',
  ]
  const ownComp = monitors.filter((b) => b.keepComp)
  if (ownComp.length)
    kept.push(
      `${ownComp.map((b) => `Bus ${b.bus} ${b.name}`).join(', ')}: the compressor already on ${ownComp.length > 1 ? 'them stays' : 'it stays'} (no monitor limiter written).`,
    )
  const keptMixes = monitors.filter((b) => b.keepSends)
  if (keptMixes.length)
    kept.push(
      `${keptMixes.map((b) => `Bus ${b.bus} ${b.name}`).join(', ')}: the mix ${keptMixes.length > 1 ? 'they have' : 'it has'} now stays (no send to ${keptMixes.length > 1 ? 'them' : 'it'} changes).`,
    )
  return {
    limiters: [
      {
        strip: mainStrip(draft.model),
        name: 'Main LR',
        thrDb: -3,
        ratio: '20',
        attackMs: 1,
        releaseMs: 100,
        why: LIMITER_WHY,
      },
    ],
    monitorLimiters: monitors
      .filter((b) => !b.keepComp)
      .flatMap((b) => (b.stereo ? [b.bus, b.bus + 1] : [b.bus])),
    matrices: planMatrices(draft),
    kept,
  }
}
