import type { Draft } from './draft'
import { setupText } from './setupText'

/**
 * Channels a Host FX slot or a monitor on USB holds keep their inputs: a
 * re-patch would move the input away from the effect set on it (or put
 * another one under it). Said when the person asked for stage order.
 */
export function heldKeepsOrder(draft: Draft): void {
  const held = draft.now?.held ?? []
  if (held.length === 0 || draft.request.options?.reorder !== true) return
  draft.warnings.push(
    setupText('heldKeepsOrder', {
      channels: held.map(({ channel, holder }) =>
        setupText('heldChannel', { channel, holder }),
      ),
    }),
  )
}
