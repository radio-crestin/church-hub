import type { StripGroupDef } from './mixerGroups'

/** The desk's tabs, in the control bar: which of the console's strips it shows. */
export const STRIP_TABS = [
  'channels',
  'groups',
  'outputs',
  'effects',
  'all',
] as const
export type StripTab = (typeof STRIP_TABS)[number]

const TAB_GROUPS: Record<
  Exclude<StripTab, 'all'>,
  readonly StripGroupDef['key'][]
> = {
  channels: ['channels', 'auxins'],
  groups: ['dcas'],
  outputs: ['buses', 'matrices', 'extramains'],
  effects: ['fxreturns', 'fxsends'],
}

/** The groups of strips a tab shows, in console order. */
export function tabGroups(
  groups: StripGroupDef[],
  tab: StripTab,
): StripGroupDef[] {
  if (tab === 'all') return groups
  return groups.filter((group) => TAB_GROUPS[tab].includes(group.key))
}

/**
 * The tabs this console has something for: strips, or on Effects its effect
 * slots, which a WING has with no strips of their own.
 */
export function stripTabsOf(
  groups: StripGroupDef[],
  effectSlots: number,
): StripTab[] {
  return STRIP_TABS.filter(
    (tab) =>
      tabGroups(groups, tab).length > 0 ||
      (tab === 'effects' && effectSlots > 0),
  )
}

/** The tab open on this console: the chosen one, or the whole desk where it has no such strips. */
export function openStripTab(
  groups: StripGroupDef[],
  chosen: StripTab,
  effectSlots: number,
): StripTab {
  return stripTabsOf(groups, effectSlots).includes(chosen) ? chosen : 'all'
}
