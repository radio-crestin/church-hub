import type { PlanBuilder } from './PlanBuilder'
import { nameAddress, userNamed } from './stripNames'
import { text } from '../../planText/planText'
import { stripText } from '../../planText/stripText'
import type { RoutingKind } from '../../routing/types'

/**
 * Names an unnamed return channel after the slot. A channel the person named
 * keeps their name unless `rename`; a rename goes in the warnings, and
 * removing the slot names it back.
 */
export function nameReturns(
  plan: PlanBuilder,
  kind: RoutingKind,
  returns: number[],
  label: string,
  rename: boolean,
): void {
  for (const channel of returns) {
    const address = nameAddress(kind, channel)
    const before = plan.value(address)
    const what = stripText(kind, channel)
    const named = text('purpose.named', { what, name: label })
    if (userNamed(before) && before !== label) {
      if (rename && plan.want(address, label, named, false)) {
        plan.warnings.push(
          text('warning.renamed', { what, before, name: label }),
        )
      } else if (!rename) {
        plan.notes.push(text('note.keepsName', { what, before, name: label }))
      }
    } else {
      plan.want(address, label, named, false)
    }
    if (kind === 'xair' && channel > 16) break // one name for the aux or FX return pair
  }
}
