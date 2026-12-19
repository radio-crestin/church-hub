import type { StripGroupDef } from './mixerGroups'

/** The desk while a DCA is spilled: only the strips in DCA `dca`, and that DCA. */
export function spillGroups(
  groups: StripGroupDef[],
  dca: number,
): StripGroupDef[] {
  return groups
    .map((group) => ({
      ...group,
      strips: group.strips.filter((strip) =>
        group.key === 'dcas' ? strip.number === dca : strip.dcas.includes(dca),
      ),
    }))
    .filter((group) => group.strips.length > 0)
}
