import type { ChannelNow, ChannelPlan, ProcessingSection } from '../types'

/** The strip fields each processing section holds (strip-relative). */
export const SECTION_FIELD: Record<ProcessingSection, RegExp> = {
  hpf: /^preamp\/hp/,
  eq: /^eq\//,
  gate: /^gate\//,
  comp: /^dyn\//,
}

/** Copies fields of the strip the input came from onto its plan (`carried`): they are written on its new strip. */
export function carry(
  c: ChannelPlan,
  strip: ChannelNow,
  keep: (field: string) => boolean,
): void {
  const fields = Object.entries(strip.fields).filter(([field]) => keep(field))
  if (fields.length) c.carried = { ...c.carried, ...Object.fromEntries(fields) }
}
