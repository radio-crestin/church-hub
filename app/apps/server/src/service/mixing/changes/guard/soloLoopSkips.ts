import { connectedSession } from '../../console/consoleConnection'
import { mixParamAddress } from '../../console/mixValueAddress'
import { activeSoloLoop } from '../../soloLoop/activeSoloLoop'
import { guardSoloLoopWrites } from '../../soloLoop/guardSoloLoopWrites'
import type { MixValue } from '../../types'
import type { SkipReason, SoloLoopNotes } from '../types'

export interface SoloLoopSkips {
  /** `solo_loop` for each change refused, in order. */
  skips: (SkipReason | null)[]
  notes: SoloLoopNotes | null
}

/**
 * The console's solo loop on a change set, whoever writes it: a change that
 * would feed the phones back round (a loop channel on the main or a send, in
 * a DCA, its input re-patched, soloed) or leave Listen deaf (the USB send
 * carrying it moved) is skipped as `solo_loop`, unless `confirmed` (the
 * person said the loop may change). Nothing is read without a loop.
 */
export async function soloLoopSkips(
  changes: MixValue[],
  confirmed: boolean,
): Promise<SoloLoopSkips> {
  if (!activeSoloLoop()) {
    return { skips: changes.map(() => null), notes: null }
  }
  const kind = connectedSession().address.kind
  const verdicts = await guardSoloLoopWrites(
    changes.map((c) => ({
      address: mixParamAddress(kind, c.target, c.param),
      value: c.value,
    })),
  )
  const refused = [
    ...new Set(verdicts.flatMap((v) => (v.refusal ? [v.refusal] : []))),
  ]
  const warnings = verdicts.flatMap((v) => (v.warning ? [v.warning] : []))
  const notes =
    refused.length + warnings.length > 0
      ? { refused, warnings, confirmed: confirmed && refused.length > 0 }
      : null
  return {
    skips: verdicts.map((v) => (v.refusal && !confirmed ? 'solo_loop' : null)),
    notes,
  }
}
