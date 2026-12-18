import type { PlanBuilder } from './PlanBuilder'
import { capitalized, channelLabel, nameAddress, userNamed } from './stripNames'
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
    const what = channelLabel(kind, channel)
    if (userNamed(before) && before !== label) {
      if (
        rename &&
        plan.want(address, label, `${what} is named "${label}"`, false)
      ) {
        plan.warnings.push(
          `${capitalized(what)} "${before}" is renamed "${label}"; removing the slot names it back.`,
        )
      } else if (!rename) {
        plan.notes.push(
          `${capitalized(what)} keeps its name "${before}" (rename: true names it "${label}").`,
        )
      }
    } else {
      plan.want(
        address,
        label,
        `${capitalized(what)} is named "${label}"`,
        false,
      )
    }
    if (kind === 'xair' && channel > 16) break // one name for the aux or FX return pair
  }
}
