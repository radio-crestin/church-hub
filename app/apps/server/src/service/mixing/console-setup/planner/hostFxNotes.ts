import type { Draft } from './draft'
import { hostReturnText } from './hostReturnText'
import { setupText } from './setupText'
import { rawText } from '../../planText/rawText'
import type { FxPlan, HostFxSlotPlan } from '../types'

/**
 * What the person reads about the setup's Host FX: which effects applying it
 * adds on the computer (undo removes them), and how to bring the console's
 * plate back if the computer stops mid-service.
 */
export function hostFxNotes(
  draft: Draft,
  fx: FxPlan[],
  hostFx: HostFxSlotPlan[],
): void {
  if (hostFx.length === 0) return
  draft.warnings.push(
    setupText('hostFxAdds', {
      effects: hostFx.map((h) =>
        setupText('hostFxOn', {
          name: rawText(h.name),
          back: hostReturnText(h.routing.returnTo),
        }),
      ),
    }),
  )
  const fallback = fx.find((f) => f.fallback)
  if (!fallback) return
  const ownReturn = hostFx.some((h) => h.returns[0] === fallback.returns[0])
  draft.manualSteps.push(
    ownReturn
      ? setupText('hostFxFallbackOwnReturn', { n: fallback.slot })
      : setupText('hostFxFallback', { slot: fallback.slot }),
  )
}
