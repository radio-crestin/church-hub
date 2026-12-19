import { channelNow, type Draft } from './draft'
import { DCA_LAYOUT, fxMembers, inGroup } from './groupLayouts'
import { setupText } from './setupText'
import { namedText } from '../../planText/namedText'
import type { ChannelPlan, FxPlan, GroupPlan, HostFxSlotPlan } from '../types'

/**
 * DCAs in layout order. A DCA the user named keeps its name and colour (kept
 * by default): a group of the same name goes on it, the others on unnamed
 * DCAs, and the channels stay in the user's other DCAs.
 */
export function planDcas(
  draft: Draft,
  channels: ChannelPlan[],
  fx: FxPlan[],
  hostFx: HostFxSlotPlan[],
): GroupPlan[] {
  const fxReturns = fxMembers(fx, hostFx)
  const used = DCA_LAYOUT[draft.model].filter((spec) =>
    spec.fx ? fxReturns.length > 0 : channels.some((c) => inGroup(spec, c)),
  )
  const users = draft.keep.dcas
    ? (draft.now?.dcas ?? []).filter((d) => d.name)
    : []
  const taken = new Set<number>()
  const groups: GroupPlan[] = []
  for (const spec of used) {
    const own = users.find(
      (d) =>
        !taken.has(d.number) &&
        d.name.toLowerCase() === spec.name.toLowerCase(),
    )
    const number =
      own?.number ??
      Array.from({ length: draft.limits.dcas }, (_, i) => i + 1).find(
        (n) => !taken.has(n) && !users.some((d) => d.number === n),
      )
    if (number === undefined) {
      if (users.length)
        draft.warnings.push(
          setupText('noDca', {
            group: spec.name,
            dcas: users.map((d) =>
              namedText(setupText('dca', { n: d.number }), d.name),
            ),
          }),
        )
      continue
    }
    taken.add(number)
    const members = spec.fx
      ? fxReturns
      : channels
          .filter((c) => inGroup(spec, c))
          .map((c) => {
            c.dcas.push(number)
            return c.name
          })
    groups.push({
      number,
      name: own?.name ?? spec.name,
      color: spec.color,
      members,
      ...(own && { keepName: true }),
      why: `${spec.why}${own ? " (the user's DCA of that name, kept)" : ''}`,
    })
  }
  // The user's DCAs the plan doesn't use keep their channels.
  for (const d of users.filter((x) => !taken.has(x.number))) {
    for (const c of channels) {
      if (
        (channelNow(draft, c.fromChannel)?.dcaMask ?? 0) &
        (1 << (d.number - 1))
      )
        c.dcas.push(d.number)
    }
  }
  for (const c of channels) c.dcas.sort((a, b) => a - b)
  return groups.sort((a, b) => a.number - b.number)
}
